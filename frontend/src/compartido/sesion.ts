import type { DatosSesion } from './sesionContext'

// Copia de la sesión real (HU 7.5) para las pantallas que leen SESION directamente
// (usuarios, roles, ventas). SesionProvider la actualiza al iniciar o cerrar sesión.
export const SESION = {
  laboratorio: '',
  sucursal: '',
  usuario: '',
  rol: '',
  usuarioId: 0,
}

// HU 7.6: nombre que se muestra para cada rol base que devuelve el backend.
export const NOMBRE_DE_ROL: Record<string, string> = {
  admin: 'Administrador',
  receptionist: 'Recepcionista',
  chemist: 'Químico',
  doctor: 'Médico',
}

export function copiarSesion(sesion: DatosSesion | null) {
  SESION.laboratorio = sesion?.laboratorio ?? ''
  SESION.sucursal = sesion?.sucursal ?? ''
  SESION.usuario = sesion?.nombre ?? ''
  SESION.rol = sesion?.nombreRol ?? ''
  SESION.usuarioId = sesion?.usuarioId ?? 0
}
