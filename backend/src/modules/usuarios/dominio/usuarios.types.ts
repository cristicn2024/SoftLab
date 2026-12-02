import type { Rol } from '../../../auth/dominio/sesion';

/** Cuenta tal como la guarda la base de datos. */
export interface CuentaGuardada {
  id: number;
  tenantId: number;
  branchId: number | null;
  branchName: string | null;
  fullName: string;
  email: string;
  passwordHash: string;
  role: Rol;
  createdAt: Date;
  isActive: boolean;
  deactivatedAt: Date | null;
  deactivatedBy: string | null;
  deactivationReason: string | null;
  lastLoginAt: Date | null;
}

export type AccionDeEstatus = 'deactivated' | 'reactivated';

export interface MovimientoDeEstatus {
  action: AccionDeEstatus;
  reason: string;
  performedByName: string;
  createdAt: Date;
}

export interface CambioDeEstatus {
  tenantId: number;
  userId: number;
  activar: boolean;
  motivo: string;
  realizadoPorId: number | null;
  realizadoPorNombre: string;
  fecha: Date;
}

export interface SucursalBasica {
  id: number;
  name: string;
}

/** Quien hace la operación (sale de los encabezados de la sesión). */
export interface Actor {
  usuarioId?: number;
  nombre: string;
}

export interface UsuarioEnLista {
  id: number;
  fullName: string;
  username: string;
  email: string;
  role: Rol;
  branchName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  deactivatedAt: string | null;
}

export interface ListaDeUsuarios {
  total: number;
  activos: number;
  usuarios: UsuarioEnLista[];
}

export interface DetalleDeUsuario extends UsuarioEnLista {
  createdAt: string;
  deactivatedBy: string | null;
  deactivationReason: string | null;
  accionesRegistradas: number;
  historial: { action: AccionDeEstatus; reason: string; performedByName: string; createdAt: string }[];
}

export interface SesionIniciada {
  usuarioId: number;
  nombre: string;
  usuario: string;
  rol: Rol;
  branchId: number;
  sucursal: string;
}
