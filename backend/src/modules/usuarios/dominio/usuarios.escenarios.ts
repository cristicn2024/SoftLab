import { randomBytes, scryptSync } from 'node:crypto';
import type { Rol } from '../../../auth/dominio/sesion';
import type { UsuariosRepository } from './usuarios.repository';
import type {
  CambioDeEstatus,
  CuentaGuardada,
  MovimientoDeEstatus,
  NuevaCuenta,
  RolAsignable,
  SucursalBasica,
} from './usuarios.types';

export const CLAVE_DE_PRUEBA = 'softlab2026';

export function hashDePrueba(clave: string): string {
  const sal = randomBytes(8).toString('hex');
  return `scrypt$${sal}$${scryptSync(clave, sal, 32).toString('hex')}`;
}

/** Repositorio en memoria para pruebas de la HU 7.6. */
export class FakeUsuariosRepository implements UsuariosRepository {
  cuentas: CuentaGuardada[] = [];
  movimientos: (MovimientoDeEstatus & { tenantId: number; userId: number })[] = [];
  sucursalesGuardadas: (SucursalBasica & { tenantId: number })[] = [];
  acciones = new Map<number, number>();
  rolesGuardados: (RolAsignable & { tenantId: number })[] = [];
  siguienteId = 100;

  agregarRol(tenantId: number, id: number, name: string, permissions: string[]) {
    this.rolesGuardados.push({ tenantId, id, name, permissions });
  }

  agregarSucursal(tenantId: number, id: number, name: string) {
    this.sucursalesGuardadas.push({ tenantId, id, name });
  }

  agregarCuenta(datos: { tenantId?: number; id: number; nombre: string; correo: string; rol?: Rol; branchId?: number | null; activa?: boolean }) {
    const tenantId = datos.tenantId ?? 1;
    const branchId = datos.branchId === undefined ? null : datos.branchId;
    const sucursal = this.sucursalesGuardadas.find((item) => item.id === branchId);
    this.cuentas.push({
      id: datos.id,
      tenantId,
      branchId,
      branchName: sucursal?.name ?? null,
      fullName: datos.nombre,
      email: datos.correo,
      passwordHash: hashDePrueba(CLAVE_DE_PRUEBA),
      role: datos.rol ?? 'receptionist',
      createdAt: new Date(2025, 2, 3),
      isActive: datos.activa ?? true,
      deactivatedAt: null,
      deactivatedBy: null,
      deactivationReason: null,
      lastLoginAt: null,
    });
  }

  async listar(tenantId: number) {
    return this.cuentas.filter((cuenta) => cuenta.tenantId === tenantId);
  }

  async buscarPorId(tenantId: number, userId: number) {
    return this.cuentas.find((cuenta) => cuenta.tenantId === tenantId && cuenta.id === userId) ?? null;
  }

  async buscarPorUsuario(tenantId: number, usuario: string) {
    return (
      this.cuentas.find(
        (cuenta) => cuenta.tenantId === tenantId && (cuenta.email === usuario || cuenta.email.startsWith(`${usuario}@`)),
      ) ?? null
    );
  }

  async contarAdminsActivos(tenantId: number) {
    return this.cuentas.filter((cuenta) => cuenta.tenantId === tenantId && cuenta.role === 'admin' && cuenta.isActive).length;
  }

  async contarAcciones(_tenantId: number, userId: number) {
    return this.acciones.get(userId) ?? 0;
  }

  async historial(tenantId: number, userId: number) {
    return this.movimientos
      .filter((movimiento) => movimiento.tenantId === tenantId && movimiento.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async cambiarEstatus(cambio: CambioDeEstatus) {
    const cuenta = this.cuentas.find((item) => item.id === cambio.userId);
    if (!cuenta) throw new Error('no existe');
    cuenta.isActive = cambio.activar;
    cuenta.deactivatedAt = cambio.activar ? null : cambio.fecha;
    cuenta.deactivatedBy = cambio.activar ? null : cambio.realizadoPorNombre;
    cuenta.deactivationReason = cambio.activar ? null : cambio.motivo;
    this.movimientos.push({
      tenantId: cambio.tenantId,
      userId: cambio.userId,
      action: cambio.activar ? 'reactivated' : 'deactivated',
      reason: cambio.motivo,
      performedByName: cambio.realizadoPorNombre,
      createdAt: cambio.fecha,
    });
  }

  async registrarAcceso(userId: number, fecha: Date) {
    const cuenta = this.cuentas.find((item) => item.id === userId);
    if (cuenta) cuenta.lastLoginAt = fecha;
  }

  async buscarSucursal(tenantId: number, branchId: number) {
    const sucursal = this.sucursalesGuardadas.find((item) => item.tenantId === tenantId && item.id === branchId);
    return sucursal ? { id: sucursal.id, name: sucursal.name } : null;
  }

  async buscarRol(tenantId: number, roleId: number) {
    const rol = this.rolesGuardados.find((item) => item.tenantId === tenantId && item.id === roleId);
    return rol ? { id: rol.id, name: rol.name, permissions: rol.permissions } : null;
  }

  async existeCorreo(correo: string) {
    return this.cuentas.some((cuenta) => cuenta.email === correo);
  }

  async dominioDeCorreo(_tenantId: number) {
    return 'lab.demo';
  }

  async crearCuenta(cuenta: NuevaCuenta) {
    const sucursal = this.sucursalesGuardadas.find((item) => item.id === cuenta.branchId);
    const rol = this.rolesGuardados.find((item) => item.id === cuenta.roleId);
    const guardada: CuentaGuardada = {
      id: this.siguienteId++,
      tenantId: cuenta.tenantId,
      branchId: cuenta.branchId,
      branchName: sucursal?.name ?? null,
      fullName: cuenta.fullName,
      email: cuenta.email,
      passwordHash: cuenta.passwordHash,
      role: cuenta.role,
      createdAt: new Date(2026, 11, 3),
      isActive: true,
      deactivatedAt: null,
      deactivatedBy: null,
      deactivationReason: null,
      lastLoginAt: null,
      roleId: cuenta.roleId,
      roleName: rol?.name ?? null,
    };
    this.cuentas.push(guardada);
    return guardada;
  }

  async estaActiva(tenantId: number, userId: number) {
    const cuenta = this.cuentas.find((item) => item.tenantId === tenantId && item.id === userId);
    return cuenta ? cuenta.isActive : null;
  }
}

/** Laboratorio de ejemplo: 2 sucursales, una administradora y dos recepcionistas. */
export function escenarioBase() {
  const repositorio = new FakeUsuariosRepository();
  repositorio.agregarSucursal(1, 10, 'Clínica Central');
  repositorio.agregarSucursal(1, 20, 'Clínica Norte');
  repositorio.agregarCuenta({ id: 1, nombre: 'Laura Méndez', correo: 'laura.mendez@lab.demo', rol: 'admin' });
  repositorio.agregarCuenta({ id: 2, nombre: 'Karla Ibarra', correo: 'karla.ibarra@lab.demo', branchId: 10 });
  repositorio.agregarCuenta({ id: 3, nombre: 'Pablo Ríos', correo: 'pablo.rios@lab.demo', branchId: 20 });
  repositorio.acciones.set(3, 1284);
  repositorio.agregarRol(1, 5, 'Administradora', ['recepcion.pacientes_ordenes', 'administracion.usuarios_roles']);
  repositorio.agregarRol(1, 6, 'Cajero', ['recepcion.pacientes_ordenes']);
  repositorio.agregarRol(1, 7, 'Químico analista', ['catalogo.estudios_rangos', 'resultados.captura']);
  repositorio.agregarRol(2, 8, 'Rol de otro laboratorio', ['recepcion.pacientes_ordenes']);
  return repositorio;
}
