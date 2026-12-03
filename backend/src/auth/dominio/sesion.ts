export type Rol = string;

export interface Sesion {
  tenantId: number;
  nombre: string;
  usuarioId?: number;
  rol?: Rol;
  /** HU 7.4: sucursal desde la que trabaja el usuario (encabezado x-branch-id). */
  sucursalId?: number;
}

export interface SesionActiva extends Sesion {
  usuarioId: number;
  sucursalId: number;
  sucursal: string;
  laboratorio: string;
  correo: string;
  rol: string;
  nombreRol: string;
  permisos: string[];
}
