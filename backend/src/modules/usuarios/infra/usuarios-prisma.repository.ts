import { Injectable } from '@nestjs/common';
import type { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { UsuariosRepository } from '../dominio/usuarios.repository';
import type {
  AccionDeEstatus,
  CambioDeEstatus,
  CuentaGuardada,
  MovimientoDeEstatus,
  NuevaCuenta,
  RolAsignable,
  SucursalBasica,
} from '../dominio/usuarios.types';

const CON_SUCURSAL = {
  branch: { select: { name: true } },
  assignedRole: { select: { name: true } },
  extraBranches: { select: { branch: { select: { name: true, tenantId: true } } } },
} satisfies Prisma.UserInclude;
type UsuarioConSucursal = Prisma.UserGetPayload<{ include: typeof CON_SUCURSAL }>;

function aCuenta(fila: UsuarioConSucursal): CuentaGuardada {
  return {
    id: fila.id,
    tenantId: fila.tenantId,
    branchId: fila.branchId,
    branchName: fila.branch?.name ?? null,
    extraBranchNames: fila.extraBranches.filter((extra) => extra.branch.tenantId === fila.tenantId).map((extra) => extra.branch.name),
    fullName: fila.fullName,
    email: fila.email,
    passwordHash: fila.passwordHash,
    role: fila.role,
    createdAt: fila.createdAt,
    isActive: fila.isActive,
    deactivatedAt: fila.deactivatedAt,
    deactivatedBy: fila.deactivatedBy,
    deactivationReason: fila.deactivationReason,
    lastLoginAt: fila.lastLoginAt,
    roleId: fila.roleId,
    roleName: fila.assignedRole?.name ?? null,
  };
}

@Injectable()
export class UsuariosPrismaRepository implements UsuariosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listar(tenantId: number): Promise<CuentaGuardada[]> {
    const filas = await this.prisma.user.findMany({
      where: { tenantId, passwordHash: { not: '!' } },
      include: CON_SUCURSAL,
      orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
    });
    return filas.map(aCuenta);
  }

  async buscarPorId(tenantId: number, userId: number): Promise<CuentaGuardada | null> {
    const fila = await this.prisma.user.findFirst({ where: { id: userId, tenantId }, include: CON_SUCURSAL });
    return fila ? aCuenta(fila) : null;
  }

  async buscarPorUsuario(tenantId: number, usuario: string): Promise<CuentaGuardada | null> {
    const filtro = usuario.includes('@') ? { equals: usuario } : { startsWith: `${usuario}@` };
    const fila = await this.prisma.user.findFirst({ where: { tenantId, email: filtro }, include: CON_SUCURSAL });
    return fila ? aCuenta(fila) : null;
  }

  contarAdminsActivos(tenantId: number): Promise<number> {
    return this.prisma.user.count({ where: { tenantId, role: 'admin', isActive: true } });
  }

  async contarAcciones(tenantId: number, userId: number): Promise<number> {
    const fila = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: {
        _count: {
          select: {
            payments: true,
            cashierOrders: true,
            validatedResults: true,
            closedCuts: true,
            criticalNotifications: true,
            instructionConfirmations: true,
            instructionDeliveries: true,
            studyAdmissionExceptions: true,
            statusLogs: true,
          },
        },
      },
    });
    if (!fila) return 0;
    let total = 0;
    for (const cantidad of Object.values(fila._count)) total += cantidad;
    return total;
  }

  async historial(tenantId: number, userId: number): Promise<MovimientoDeEstatus[]> {
    const filas = await this.prisma.userStatusLog.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: 'desc' },
    });
    return filas.map((fila) => ({
      action: fila.action as AccionDeEstatus,
      reason: fila.reason,
      performedByName: fila.performedByName,
      createdAt: fila.createdAt,
    }));
  }

  async cambiarEstatus(cambio: CambioDeEstatus): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: cambio.userId },
        data: cambio.activar
          ? { isActive: true, deactivatedAt: null, deactivatedBy: null, deactivationReason: null }
          : {
              isActive: false,
              deactivatedAt: cambio.fecha,
              deactivatedBy: cambio.realizadoPorNombre,
              deactivationReason: cambio.motivo,
            },
      }),
      this.prisma.userStatusLog.create({
        data: {
          tenantId: cambio.tenantId,
          userId: cambio.userId,
          action: cambio.activar ? 'reactivated' : 'deactivated',
          reason: cambio.motivo,
          performedById: cambio.realizadoPorId,
          performedByName: cambio.realizadoPorNombre,
          createdAt: cambio.fecha,
        },
      }),
    ]);
  }

  async registrarAcceso(userId: number, fecha: Date): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: fecha } });
  }

  buscarSucursal(tenantId: number, branchId: number): Promise<SucursalBasica | null> {
    return this.prisma.branch.findFirst({ where: { id: branchId, tenantId }, select: { id: true, name: true } });
  }

  async estaActiva(tenantId: number, userId: number): Promise<boolean | null> {
    const fila = await this.prisma.user.findFirst({ where: { id: userId, tenantId }, select: { isActive: true } });
    return fila ? fila.isActive : null;
  }

  async buscarRol(tenantId: number, roleId: number): Promise<RolAsignable | null> {
    const fila = await this.prisma.role.findFirst({
      where: { id: roleId, tenantId },
      select: { id: true, name: true, permissions: { select: { permissionKey: true } } },
    });
    if (!fila) return null;
    return { id: fila.id, name: fila.name, permissions: fila.permissions.map((permiso) => permiso.permissionKey) };
  }

  async existeCorreo(correo: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email: correo } })) > 0;
  }

  async dominioDeCorreo(tenantId: number): Promise<string> {
    const laboratorio = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { subdomain: true } });
    return `${laboratorio.subdomain}.demo`;
  }

  async crearCuenta(cuenta: NuevaCuenta): Promise<CuentaGuardada> {
    const fila = await this.prisma.user.create({
      data: {
        tenantId: cuenta.tenantId,
        branchId: cuenta.branchId,
        fullName: cuenta.fullName,
        email: cuenta.email,
        passwordHash: cuenta.passwordHash,
        // Desde la HU 7.5 el tipo Rol es string; aquí siempre llega uno de los roles base.
        role: cuenta.role as UserRole,
        roleId: cuenta.roleId,
      },
      include: CON_SUCURSAL,
    });
    return aCuenta(fila);
  }
}
