import type {
  ActualizarRolDatos,
  AuditoriaRol,
  CrearRolDatos,
  RolRegistro,
} from './roles.types';

export interface RolesRepository {
  listar(tenantId: number): Promise<RolRegistro[]>;
  buscar(tenantId: number, id: number): Promise<RolRegistro | null>;
  crear(datos: CrearRolDatos): Promise<RolRegistro>;
  actualizar(datos: ActualizarRolDatos): Promise<RolRegistro>;
  listarAuditoria(tenantId: number): Promise<AuditoriaRol[]>;
  permisosDeUsuario(
    tenantId: number,
    userId: number,
  ): Promise<{ role: { id: number; name: string } | null; permissions: string[] }>;
}
