import { NOMBRE_DE_ROL } from '../../compartido/sesion'

export function nombreDeRol(rol: string): string {
  return NOMBRE_DE_ROL[rol] ?? rol
}

/** "Hoy 09:02", "Ayer 18:40" o "18 oct 2026". */
export function ultimoAcceso(fechaIso: string | null, ahora = new Date()): string {
  if (!fechaIso) return 'Nunca'
  const fecha = new Date(fechaIso)
  const hora = fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  const dia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
  const diferencia = Math.round((hoy.getTime() - dia.getTime()) / 86_400_000)
  if (diferencia === 0) return `Hoy ${hora}`
  if (diferencia === 1) return `Ayer ${hora}`
  return fechaCorta(fechaIso)
}

/** "03 mar 2025" */
export function fechaCorta(fechaIso: string): string {
  return new Date(fechaIso)
    .toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace('.', '')
}

export const LARGO_MINIMO_CLAVE = 8

export type DatosDelFormulario = {
  nombre: string
  usuario: string
  clave: string
  confirmar: string
  roleId: string
  branchId: string
}

export type ErroresDelFormulario = Partial<Record<keyof DatosDelFormulario, string>>

/** Mismas reglas que el backend, para avisar antes de enviar. */
export function validarFormulario(datos: DatosDelFormulario, rolEsAdministrador: boolean): ErroresDelFormulario {
  const errores: ErroresDelFormulario = {}
  if (datos.nombre.trim().length < 3) errores.nombre = 'Escribe el nombre completo.'
  if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(datos.usuario.trim().toLowerCase())) {
    errores.usuario = 'De 3 a 40 caracteres: letras, números, punto, guion o guion bajo.'
  }
  if (datos.clave.length < LARGO_MINIMO_CLAVE) errores.clave = `Mínimo ${LARGO_MINIMO_CLAVE} caracteres.`
  if (datos.confirmar !== datos.clave) errores.confirmar = 'Las contraseñas no coinciden.'
  if (datos.roleId === '') errores.roleId = 'Selecciona un rol.'
  if (!rolEsAdministrador && datos.roleId !== '' && datos.branchId === '') errores.branchId = 'Selecciona la sucursal.'
  return errores
}
