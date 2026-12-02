// Sesión de demostración: se usa mientras nadie haya iniciado sesión.
const SESION_DEMO = {
  laboratorio: 'Laboratorio Santa Lucía',
  sucursal: 'Clínica Central',
  usuario: 'Laura Méndez',
  rol: 'Administradora',
  // HU 7.6: id de la cuenta con la que se inició sesión (0 = sesión de demostración).
  usuarioId: 0,
}

export type SesionGuardada = typeof SESION_DEMO

const CLAVE_ALMACEN = 'softlab.sesion'

// HU 7.6: nombre que se muestra para cada rol que devuelve el backend.
export const NOMBRE_DE_ROL: Record<string, string> = {
  admin: 'Administrador',
  receptionist: 'Recepcionista',
  chemist: 'Químico',
  doctor: 'Médico',
}

function leerGuardada(): SesionGuardada | null {
  try {
    const texto = sessionStorage.getItem(CLAVE_ALMACEN)
    if (!texto) return null
    const datos = JSON.parse(texto) as Partial<SesionGuardada>
    if (typeof datos.usuario !== 'string' || typeof datos.usuarioId !== 'number') return null
    return { ...SESION_DEMO, ...datos }
  } catch {
    return null
  }
}

export const SESION: SesionGuardada = leerGuardada() ?? SESION_DEMO

export function guardarSesion(datos: Omit<SesionGuardada, 'laboratorio'>) {
  try {
    sessionStorage.setItem(CLAVE_ALMACEN, JSON.stringify({ ...datos, laboratorio: SESION_DEMO.laboratorio }))
  } catch {
    // Sin almacenamiento (modo privado): la sesión dura solo esta página.
  }
}

export function cerrarSesion() {
  try {
    sessionStorage.removeItem(CLAVE_ALMACEN)
  } catch {
    // Nada que borrar.
  }
}
