import type {
  CambioDeEstatus,
  CuentaGuardada,
  MovimientoDeEstatus,
  NuevaCuenta,
  RolAsignable,
  SucursalBasica,
} from './usuarios.types';

export interface UsuariosRepository {
  listar(tenantId: number): Promise<CuentaGuardada[]>;
  buscarPorId(tenantId: number, userId: number): Promise<CuentaGuardada | null>;
  /** Busca por correo completo o por la parte antes de la @ (laura.mendez). */
  buscarPorUsuario(tenantId: number, usuario: string): Promise<CuentaGuardada | null>;
  contarAdminsActivos(tenantId: number): Promise<number>;
  /** Pagos, órdenes, resultados validados, cortes y demás registros hechos por la cuenta. */
  contarAcciones(tenantId: number, userId: number): Promise<number>;
  historial(tenantId: number, userId: number): Promise<MovimientoDeEstatus[]>;
  /** Cambia el estatus y deja el movimiento en la bitácora en una sola transacción. */
  cambiarEstatus(cambio: CambioDeEstatus): Promise<void>;
  registrarAcceso(userId: number, fecha: Date): Promise<void>;
  buscarSucursal(tenantId: number, branchId: number): Promise<SucursalBasica | null>;
  /** Estatus mínimo para revisar la sesión en cada petición. null si no existe. */
  estaActiva(tenantId: number, userId: number): Promise<boolean | null>;
  /** HU 7.2: rol personalizado del laboratorio con sus permisos. null si no existe. */
  buscarRol(tenantId: number, roleId: number): Promise<RolAsignable | null>;
  /** El correo es único en toda la base, no solo por laboratorio. */
  existeCorreo(correo: string): Promise<boolean>;
  /** Parte del correo después de la @ que le toca a las cuentas de este laboratorio. */
  dominioDeCorreo(tenantId: number): Promise<string>;
  crearCuenta(cuenta: NuevaCuenta): Promise<CuentaGuardada>;
}
