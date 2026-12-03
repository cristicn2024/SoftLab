import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Rol } from '../../../auth/dominio/sesion';
import { DatosDeUsuarioInvalidosError } from './usuarios.errors';

export const LARGO_MAXIMO_MOTIVO = 255;

/** "laura.mendez@santalucia.demo" -> "laura.mendez" */
export function nombreDeUsuario(correo: string): string {
  const arroba = correo.indexOf('@');
  if (arroba === -1) return correo;
  return correo.slice(0, arroba);
}

/** Compara contra el formato que usa el seed: scrypt$sal$hash (hex). */
export function claveCorrecta(clave: string, guardada: string): boolean {
  const partes = guardada.split('$');
  if (partes.length !== 3 || partes[0] !== 'scrypt') return false;
  const esperado = Buffer.from(partes[2], 'hex');
  if (esperado.length === 0) return false;
  const calculado = scryptSync(clave, partes[1], esperado.length);
  return timingSafeEqual(calculado, esperado);
}

export function limpiarMotivo(motivo: unknown): string {
  if (typeof motivo !== 'string') return '';
  return motivo.trim();
}

export const LARGO_MINIMO_CLAVE = 8;
export const LARGO_MAXIMO_CLAVE = 200;
const USUARIO_VALIDO = /^[a-z0-9][a-z0-9._-]{2,39}$/;

/** Misma forma que usa el seed: scrypt$sal$hash (hex). */
export function hashDeClave(clave: string): string {
  const sal = randomBytes(8).toString('hex');
  return `scrypt$${sal}$${scryptSync(clave, sal, 32).toString('hex')}`;
}

export function validarNombreCompleto(nombre: unknown): string {
  const limpio = typeof nombre === 'string' ? nombre.trim().replace(/\s+/g, ' ') : '';
  if (limpio.length < 3 || limpio.length > 150) {
    throw new DatosDeUsuarioInvalidosError('Escribe el nombre completo (de 3 a 150 caracteres)');
  }
  return limpio;
}

export function validarNombreDeUsuario(usuario: unknown): string {
  const limpio = typeof usuario === 'string' ? usuario.trim().toLowerCase() : '';
  if (!USUARIO_VALIDO.test(limpio)) {
    throw new DatosDeUsuarioInvalidosError(
      'El usuario debe tener de 3 a 40 caracteres: letras, números, punto, guion o guion bajo',
    );
  }
  return limpio;
}

export function validarClave(clave: unknown): string {
  if (typeof clave !== 'string' || clave.length < LARGO_MINIMO_CLAVE) {
    throw new DatosDeUsuarioInvalidosError(`La contraseña debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres`);
  }
  if (clave.length > LARGO_MAXIMO_CLAVE || clave.trim() === '') {
    throw new DatosDeUsuarioInvalidosError('La contraseña no es válida');
  }
  return clave;
}

export function validarId(valor: unknown, mensaje: string): number {
  const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  if (typeof numero !== 'number' || !Number.isInteger(numero) || numero <= 0) {
    throw new DatosDeUsuarioInvalidosError(mensaje);
  }
  return numero;
}

/**
 * La tabla users todavía exige un rol base (admin, chemist o receptionist) que usan las rutas
 * existentes. Se deduce de los permisos del rol personalizado para que ambos queden de acuerdo.
 */
export function rolBaseSegunPermisos(permisos: string[]): Rol {
  if (permisos.includes('administracion.usuarios_roles')) return 'admin';
  if (permisos.some((permiso) => permiso.startsWith('resultados.'))) return 'chemist';
  return 'receptionist';
}
