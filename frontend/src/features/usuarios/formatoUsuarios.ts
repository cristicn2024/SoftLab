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
