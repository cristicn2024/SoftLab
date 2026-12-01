import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { PERMISO_ADMINISTRACION } from '../dominio/roles.catalogo';
import type { RolesRepository } from '../dominio/roles.repository';
import { quitaPermisoAdministracion } from '../dominio/roles.rules';
import type {
  ActualizarRolDatos,
  AuditoriaRol,
  CrearRolDatos,
  RolRegistro,
} from '../dominio/roles.types';

const INCLUIR_ROL = {
  permissions: { orderBy: { permissionKey: 'asc' as const } },
  _count: { select: { users: true } },
};

function contenidoParaAuditoria(rol: {
  name: string;
  permissions: Array<{ permissionKey: string }>;
}) {
  return {
    name: rol.name,
    permissions: rol.permissions.map(permiso => permiso.permissionKey).sort(),
  };
}

function esConflictoDeUnicidad(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class RolesPrismaRepository implements RolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  listar(tenantId: number): Promise<RolRegistro[]> {
    return this.prisma.role.findMany({
      where: { tenantId },
      include: INCLUIR_ROL,
      orderBy: { name: 'asc' },
    });
  }

  buscar(tenantId: number, id: number): Promise<RolRegistro | null> {
    return this.prisma.role.findFirst({
      where: { tenantId, id },
      include: INCLUIR_ROL,
    });
  }

  crear(datos: CrearRolDatos): Promise<RolRegistro> {
    return this.conConflictoDeNombre(async () =>
      this.prisma.$transaction(async tx => {
        await this.bloquearLaboratorio(tx, datos.tenantId);

        const existente = await tx.role.findFirst({
          where: { tenantId: datos.tenantId, normalizedName: datos.normalizedName },
          select: { id: true },
        });
        if (existente !== null) throw new ConflictException('Ya existe un rol con ese nombre en este laboratorio');

        const rol = await tx.role.create({
          data: {
            tenantId: datos.tenantId,
            name: datos.name,
            normalizedName: datos.normalizedName,
            permissions: {
              create: datos.permissions.map(permissionKey => ({ permissionKey })),
            },
          },
          include: INCLUIR_ROL,
        });

        await tx.roleAudit.create({
          data: {
            tenantId: datos.tenantId,
            roleId: rol.id,
            userName: datos.userName,
            action: 'create',
            before: Prisma.DbNull,
            after: contenidoParaAuditoria(rol),
          },
        });

        return rol;
      }),
    );
  }

  actualizar(datos: ActualizarRolDatos): Promise<RolRegistro> {
    return this.conConflictoDeNombre(async () =>
      this.prisma.$transaction(async tx => {
        await this.bloquearLaboratorio(tx, datos.tenantId);

        const anterior = await tx.role.findFirst({
          where: { tenantId: datos.tenantId, id: datos.id },
          include: INCLUIR_ROL,
        });
        if (anterior === null) throw new NotFoundException('Rol no encontrado');

        const existente = await tx.role.findFirst({
          where: {
            tenantId: datos.tenantId,
            normalizedName: datos.normalizedName,
            NOT: { id: datos.id },
          },
          select: { id: true },
        });
        if (existente !== null) throw new ConflictException('Ya existe un rol con ese nombre en este laboratorio');

        const permisosAnteriores = anterior.permissions.map(permiso => permiso.permissionKey);
        if (quitaPermisoAdministracion(permisosAnteriores, datos.permissions)) {
          const otros = await tx.rolePermission.count({
            where: {
              permissionKey: PERMISO_ADMINISTRACION,
              role: { tenantId: datos.tenantId, NOT: { id: datos.id } },
            },
          });
          if (otros === 0) {
            throw new ConflictException(
              'El laboratorio debe conservar al menos un rol con permiso de administración de usuarios y roles',
            );
          }
        }

        const actualizado = await tx.role.update({
          where: { id: datos.id },
          data: {
            name: datos.name,
            normalizedName: datos.normalizedName,
            permissions: {
              deleteMany: {},
              create: datos.permissions.map(permissionKey => ({ permissionKey })),
            },
          },
          include: INCLUIR_ROL,
        });

        await tx.roleAudit.create({
          data: {
            tenantId: datos.tenantId,
            roleId: actualizado.id,
            userName: datos.userName,
            action: 'update',
            before: contenidoParaAuditoria(anterior),
            after: contenidoParaAuditoria(actualizado),
          },
        });

        return actualizado;
      }),
    );
  }

  listarAuditoria(tenantId: number): Promise<AuditoriaRol[]> {
    return this.prisma.roleAudit.findMany({
      where: { tenantId },
      include: { role: { select: { id: true, name: true } } },
      orderBy: { id: 'desc' },
      take: 200,
    });
  }

  async permisosDeUsuario(
    tenantId: number,
    userId: number,
  ): Promise<{ role: { id: number; name: string } | null; permissions: string[] }> {
    const usuario = await this.prisma.user.findFirst({
      where: { tenantId, id: userId },
      select: {
        assignedRole: {
          select: {
            id: true,
            name: true,
            permissions: { select: { permissionKey: true } },
          },
        },
      },
    });

    if (usuario === null || usuario.assignedRole === null) {
      return { role: null, permissions: [] };
    }

    return {
      role: { id: usuario.assignedRole.id, name: usuario.assignedRole.name },
      permissions: usuario.assignedRole.permissions
        .map(permiso => permiso.permissionKey)
        .sort(),
    };
  }

  private async bloquearLaboratorio(tx: Prisma.TransactionClient, tenantId: number): Promise<void> {
    // Serializa las escrituras de roles del laboratorio para evitar nombres duplicados concurrentes.
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${tenantId} FOR UPDATE`;
  }

  private async conConflictoDeNombre<T>(operacion: () => Promise<T>): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (esConflictoDeUnicidad(error)) {
        throw new ConflictException('Ya existe un rol con ese nombre en este laboratorio');
      }
      throw error;
    }
  }
}
