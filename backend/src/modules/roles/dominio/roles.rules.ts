import { esPermisoValido, PERMISO_ADMINISTRACION } from './roles.catalogo';

export const LONGITUD_MINIMA_NOMBRE = 2;
export const LONGITUD_MAXIMA_NOMBRE = 60;

export class RolInvalidoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'RolInvalidoError';
  }
}

/**
 * Normaliza el nombre para comparar unicidad por laboratorio.
 * No distingue mayúsculas/minúsculas, acentos ni espacios repetidos en los extremos.
 */
export function normalizarNombre(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function validarNombre(valor: unknown): string {
  if (typeof valor !== 'string' || valor.trim().length === 0) {
    throw new RolInvalidoError('El nombre del rol es obligatorio');
  }

  const nombre = valor.trim().replace(/\s+/g, ' ');
  if (nombre.length < LONGITUD_MINIMA_NOMBRE || nombre.length > LONGITUD_MAXIMA_NOMBRE) {
    throw new RolInvalidoError(
      `El nombre del rol debe tener entre ${LONGITUD_MINIMA_NOMBRE} y ${LONGITUD_MAXIMA_NOMBRE} caracteres`,
    );
  }
  return nombre;
}

export function normalizarPermisos(valor: unknown): string[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new RolInvalidoError('Selecciona al menos un permiso');
  }

  const permisos = new Set<string>();
  for (const permiso of valor) {
    if (!esPermisoValido(permiso)) {
      throw new RolInvalidoError('Uno o más permisos no son válidos');
    }
    permisos.add(permiso);
  }

  return [...permisos].sort();
}

export function quitaPermisoAdministracion(
  permisosAnteriores: string[],
  permisosNuevos: string[],
): boolean {
  const tenia = permisosAnteriores.includes(PERMISO_ADMINISTRACION);
  const conserva = permisosNuevos.includes(PERMISO_ADMINISTRACION);
  return tenia && !conserva;
}
