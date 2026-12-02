import { scryptSync, timingSafeEqual } from 'node:crypto';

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
