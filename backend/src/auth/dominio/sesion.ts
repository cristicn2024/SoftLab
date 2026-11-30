export type Rol = 'admin' | 'receptionist' | 'chemist' | 'doctor';

export interface Sesion {
  tenantId: number;
  nombre: string;
  usuarioId?: number;
  rol?: Rol;
  /** HU 7.4: sucursal desde la que trabaja el usuario (encabezado x-branch-id). */
  sucursalId?: number;
}
