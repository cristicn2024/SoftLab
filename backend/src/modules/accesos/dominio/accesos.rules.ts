import { AsignacionInvalidaError, SucursalDeSesionRequeridaError } from './accesos.errors';

// HU 7.3 · Las sucursales permitidas de un empleado son su sucursal principal (users.branch_id)
// más las adicionales (user_branches). El login y el guard de sesión (HU 7.5) leen ambas.
export interface Asignacion {
  principalId: number | null;
  extras: number[];
}

export interface SolicitudAsignacion {
  sucursalIds: number[];
  principalId: number | null;
}

export const MAX_SUCURSALES = 100;

function esId(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

export function leerSolicitud(cuerpo: unknown): SolicitudAsignacion {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new AsignacionInvalidaError('Envía las sucursales permitidas del empleado.');
  }
  const datos = cuerpo as Record<string, unknown>;
  for (const campo of Object.keys(datos)) {
    if (campo !== 'sucursalIds' && campo !== 'principalId') {
      throw new AsignacionInvalidaError(`Campo no permitido: ${campo}.`);
    }
  }

  const ids = datos.sucursalIds;
  if (!Array.isArray(ids) || !ids.every(esId)) {
    throw new AsignacionInvalidaError('sucursalIds debe ser una lista de identificadores de sucursal.');
  }
  if (ids.length > MAX_SUCURSALES) {
    throw new AsignacionInvalidaError(`Un empleado puede tener como máximo ${MAX_SUCURSALES} sucursales.`);
  }
  if (new Set(ids).size !== ids.length) {
    throw new AsignacionInvalidaError('Hay sucursales repetidas en la selección.');
  }

  const principal = datos.principalId ?? null;
  if (principal !== null && !esId(principal)) {
    throw new AsignacionInvalidaError('principalId debe ser un identificador de sucursal.');
  }
  if (principal !== null && !ids.includes(principal)) {
    throw new AsignacionInvalidaError('La sucursal principal debe estar entre las sucursales permitidas.');
  }
  return { sucursalIds: ids, principalId: principal };
}

export function sucursalesPermitidas(asignacion: Asignacion): number[] {
  const todas = asignacion.principalId === null ? asignacion.extras : [asignacion.principalId, ...asignacion.extras];
  return [...new Set(todas)];
}

// Si no se indica principal se conserva la actual cuando sigue permitida; si no, la primera elegida.
export function planearAsignacion(actual: Asignacion, solicitud: SolicitudAsignacion): Asignacion {
  const ids = solicitud.sucursalIds;
  let principalId = solicitud.principalId;
  if (principalId === null && actual.principalId !== null && ids.includes(actual.principalId)) {
    principalId = actual.principalId;
  }
  if (principalId === null && ids.length > 0) principalId = ids[0];

  const extras = ids.filter(id => id !== principalId).sort((a, b) => a - b);
  return { principalId, extras };
}

// Quitarse la sucursal de la sesión activa cerraría de inmediato la sesión del propio administrador.
export function validarSesionPropia(
  empleadoId: number,
  sesion: { usuarioId?: number; sucursalId?: number },
  nueva: Asignacion,
) {
  if (sesion.usuarioId !== empleadoId || sesion.sucursalId === undefined) return;
  if (!sucursalesPermitidas(nueva).includes(sesion.sucursalId)) throw new SucursalDeSesionRequeridaError();
}
