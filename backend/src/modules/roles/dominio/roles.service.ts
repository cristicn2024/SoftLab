import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { catalogoDePermisos } from './roles.catalogo';
import type { RolesRepository } from './roles.repository';
import { normalizarNombre, normalizarPermisos, RolInvalidoError, validarNombre } from './roles.rules';
import type {
  ActualizarRolDatos,
  CrearRolDatos,
  RolGuardadoSalida,
  RolRegistro,
  RolSalida,
} from './roles.types';
import { ROLES_REPOSITORY } from '../roles.tokens';

@Injectable()
export class RolesService {
  constructor(
    @Inject(ROLES_REPOSITORY)
    private readonly repositorio: RolesRepository,
  ) {}

  listar(tenantId: number): Promise<RolSalida[]> {
    return this.repositorio.listar(tenantId).then(roles => roles.map(rol => this.aSalida(rol)));
  }

  catalogo() {
    return catalogoDePermisos();
  }

  async detalle(tenantId: number, id: number): Promise<RolSalida> {
    const rol = await this.repositorio.buscar(tenantId, id);
    if (rol === null) throw new NotFoundException('Rol no encontrado');
    return this.aSalida(rol);
  }

  async crear(
    tenantId: number,
    userName: string,
    datos: { name?: unknown; permissions?: unknown },
  ): Promise<RolGuardadoSalida> {
    const { name, normalizedName, permissions } = this.validar(datos);
    const rol = await this.repositorio.crear({
      tenantId,
      name,
      normalizedName,
      permissions,
      userName,
    } satisfies CrearRolDatos);

    return {
      ...this.aSalida(rol),
      message: 'Rol creado correctamente',
      affectedUsers: rol._count.users,
    };
  }

  async actualizar(
    tenantId: number,
    id: number,
    userName: string,
    datos: { name?: unknown; permissions?: unknown },
  ): Promise<RolGuardadoSalida> {
    const { name, normalizedName, permissions } = this.validar(datos);
    const rol = await this.repositorio.actualizar({
      tenantId,
      id,
      name,
      normalizedName,
      permissions,
      userName,
    } satisfies ActualizarRolDatos);

    return {
      ...this.aSalida(rol),
      message: `Rol actualizado. El cambio se aplicó a ${rol._count.users} usuario(s)`,
      affectedUsers: rol._count.users,
    };
  }

  auditoria(tenantId: number) {
    return this.repositorio.listarAuditoria(tenantId);
  }

  permisosEfectivos(tenantId: number, userId: number) {
    return this.repositorio.permisosDeUsuario(tenantId, userId);
  }

  private validar(datos: { name?: unknown; permissions?: unknown }) {
    try {
      const name = validarNombre(datos.name);
      const permissions = normalizarPermisos(datos.permissions);
      return { name, normalizedName: normalizarNombre(name), permissions };
    } catch (error) {
      if (error instanceof RolInvalidoError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  private aSalida(rol: RolRegistro): RolSalida {
    return {
      id: rol.id,
      name: rol.name,
      isSystem: rol.isSystem,
      userCount: rol._count.users,
      permissions: rol.permissions.map(permiso => permiso.permissionKey).sort(),
      createdAt: rol.createdAt,
      updatedAt: rol.updatedAt,
    };
  }
}
