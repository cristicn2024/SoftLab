import {
  CredencialesInvalidasError,
  CuentaDesactivadaError,
  MotivoObligatorioError,
  NoPuedeDesactivarseASiMismoError,
  SucursalNoEncontradaError,
  SucursalSinPermisoError,
  UltimoAdministradorError,
  UsuarioNoEncontradoError,
  UsuarioYaActivoError,
  UsuarioYaInactivoError,
} from './usuarios.errors';
import type { UsuariosRepository } from './usuarios.repository';
import { claveCorrecta, LARGO_MAXIMO_MOTIVO, limpiarMotivo, nombreDeUsuario } from './usuarios.rules';
import type {
  Actor,
  CuentaGuardada,
  DetalleDeUsuario,
  ListaDeUsuarios,
  SesionIniciada,
  UsuarioEnLista,
} from './usuarios.types';

const TODAS_LAS_SUCURSALES = 'Todas';

/** El administrador opera en todas las sucursales; los demás, solo en la suya. */
function sucursalFija(cuenta: CuentaGuardada): number | null {
  return cuenta.role === 'admin' ? null : cuenta.branchId;
}

function aLista(cuenta: CuentaGuardada): UsuarioEnLista {
  return {
    id: cuenta.id,
    fullName: cuenta.fullName,
    username: nombreDeUsuario(cuenta.email),
    email: cuenta.email,
    role: cuenta.role,
    branchName: sucursalFija(cuenta) === null ? TODAS_LAS_SUCURSALES : (cuenta.branchName ?? TODAS_LAS_SUCURSALES),
    isActive: cuenta.isActive,
    lastLoginAt: cuenta.lastLoginAt?.toISOString() ?? null,
    deactivatedAt: cuenta.deactivatedAt?.toISOString() ?? null,
  };
}

function motivoValido(motivo: unknown): string {
  const limpio = limpiarMotivo(motivo);
  if (limpio === '' || limpio.length > LARGO_MAXIMO_MOTIVO) throw new MotivoObligatorioError();
  return limpio;
}

/**
 * HU 7.6 · Desactivación de usuarios.
 * Desactivar nunca borra la cuenta: solo la bloquea, así sus pagos, órdenes,
 * resultados y cortes siguen ligados a ella para auditorías.
 */
export class UsuariosService {
  constructor(private readonly repositorio: UsuariosRepository) {}

  async listar(tenantId: number): Promise<ListaDeUsuarios> {
    const cuentas = await this.repositorio.listar(tenantId);
    const usuarios = cuentas.map(aLista);
    return {
      total: usuarios.length,
      activos: usuarios.filter((usuario) => usuario.isActive).length,
      usuarios,
    };
  }

  async detalle(tenantId: number, userId: number): Promise<DetalleDeUsuario> {
    const cuenta = await this.buscar(tenantId, userId);
    const [acciones, historial] = await Promise.all([
      this.repositorio.contarAcciones(tenantId, userId),
      this.repositorio.historial(tenantId, userId),
    ]);
    return {
      ...aLista(cuenta),
      createdAt: cuenta.createdAt.toISOString(),
      deactivatedBy: cuenta.deactivatedBy,
      deactivationReason: cuenta.deactivationReason,
      accionesRegistradas: acciones,
      historial: historial.map((movimiento) => ({ ...movimiento, createdAt: movimiento.createdAt.toISOString() })),
    };
  }

  async desactivar(tenantId: number, userId: number, motivo: unknown, actor: Actor, ahora: Date): Promise<DetalleDeUsuario> {
    const cuenta = await this.buscar(tenantId, userId);
    const limpio = motivoValido(motivo);
    if (!cuenta.isActive) throw new UsuarioYaInactivoError();
    if (actor.usuarioId === userId) throw new NoPuedeDesactivarseASiMismoError();
    if (cuenta.role === 'admin' && (await this.repositorio.contarAdminsActivos(tenantId)) <= 1) {
      throw new UltimoAdministradorError();
    }

    await this.repositorio.cambiarEstatus({
      tenantId,
      userId,
      activar: false,
      motivo: limpio,
      realizadoPorId: actor.usuarioId ?? null,
      realizadoPorNombre: actor.nombre,
      fecha: ahora,
    });
    return this.detalle(tenantId, userId);
  }

  async reactivar(tenantId: number, userId: number, motivo: unknown, actor: Actor, ahora: Date): Promise<DetalleDeUsuario> {
    const cuenta = await this.buscar(tenantId, userId);
    const limpio = motivoValido(motivo);
    if (cuenta.isActive) throw new UsuarioYaActivoError();

    await this.repositorio.cambiarEstatus({
      tenantId,
      userId,
      activar: true,
      motivo: limpio,
      realizadoPorId: actor.usuarioId ?? null,
      realizadoPorNombre: actor.nombre,
      fecha: ahora,
    });
    return this.detalle(tenantId, userId);
  }

  async iniciarSesion(
    tenantId: number,
    datos: { usuario: string; clave: string; branchId?: number },
    ahora: Date,
  ): Promise<SesionIniciada> {
    const cuenta = await this.repositorio.buscarPorUsuario(tenantId, datos.usuario.trim().toLowerCase());
    if (!cuenta || !claveCorrecta(datos.clave, cuenta.passwordHash)) throw new CredencialesInvalidasError();
    // El estatus se revisa después de la contraseña para no revelar qué cuentas existen.
    if (!cuenta.isActive) throw new CuentaDesactivadaError();

    let branchId = cuenta.branchId;
    let sucursal = cuenta.branchName;
    if (datos.branchId !== undefined) {
      const asignada = sucursalFija(cuenta);
      if (asignada !== null && asignada !== datos.branchId) throw new SucursalSinPermisoError();
      const elegida = await this.repositorio.buscarSucursal(tenantId, datos.branchId);
      if (!elegida) throw new SucursalNoEncontradaError();
      branchId = elegida.id;
      sucursal = elegida.name;
    }
    if (branchId === null || sucursal === null) throw new SucursalNoEncontradaError();

    await this.repositorio.registrarAcceso(cuenta.id, ahora);
    return {
      usuarioId: cuenta.id,
      nombre: cuenta.fullName,
      usuario: nombreDeUsuario(cuenta.email),
      rol: cuenta.role,
      branchId,
      sucursal,
    };
  }

  /** Lo usa el guard en cada petición: si la cuenta se desactivó, se corta la sesión de inmediato. */
  async revisarSesion(tenantId: number, userId: number): Promise<void> {
    const activa = await this.repositorio.estaActiva(tenantId, userId);
    if (activa === false) throw new CuentaDesactivadaError();
  }

  private async buscar(tenantId: number, userId: number): Promise<CuentaGuardada> {
    const cuenta = await this.repositorio.buscarPorId(tenantId, userId);
    if (!cuenta) throw new UsuarioNoEncontradoError();
    return cuenta;
  }
}
