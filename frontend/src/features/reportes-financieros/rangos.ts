// HU 9.1 · Rangos de fechas y formatos del reporte de ventas.

export type Agrupacion = 'daily' | 'weekly' | 'monthly' | 'annual'
export type ClaveRango = 'mes' | 'tres-meses' | 'anio' | 'anio-anterior' | 'cinco-anios' | 'personalizado'

export const PESTANAS: { valor: Agrupacion; etiqueta: string; titulo: string }[] = [
  { valor: 'monthly', etiqueta: 'Mensual', titulo: 'Ingresos mensuales' },
  { valor: 'daily', etiqueta: 'Diario', titulo: 'Ingresos diarios' },
  { valor: 'weekly', etiqueta: 'Semanal', titulo: 'Ingresos semanales' },
  { valor: 'annual', etiqueta: 'Anual', titulo: 'Ingresos anuales' },
]

/** Rango que se propone al cambiar de pestaña, para que la gráfica se lea bien. */
export const RANGO_POR_AGRUPACION: Record<Agrupacion, ClaveRango> = {
  monthly: 'anio',
  daily: 'mes',
  weekly: 'tres-meses',
  annual: 'cinco-anios',
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

function dos(valor: number): string {
  return String(valor).padStart(2, '0')
}

export function aTextoFecha(fecha: Date): string {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}

export function rangoDe(clave: Exclude<ClaveRango, 'personalizado'>, hoy = new Date()): { from: string; to: string } {
  const anio = hoy.getFullYear()
  const mes = hoy.getMonth()
  if (clave === 'mes') return { from: aTextoFecha(new Date(anio, mes, 1)), to: aTextoFecha(hoy) }
  if (clave === 'tres-meses') return { from: aTextoFecha(new Date(anio, mes - 2, 1)), to: aTextoFecha(hoy) }
  if (clave === 'anio') return { from: aTextoFecha(new Date(anio, 0, 1)), to: aTextoFecha(hoy) }
  if (clave === 'anio-anterior') return { from: aTextoFecha(new Date(anio - 1, 0, 1)), to: aTextoFecha(new Date(anio - 1, 11, 31)) }
  return { from: aTextoFecha(new Date(anio - 4, 0, 1)), to: aTextoFecha(hoy) }
}

/** Texto como el del prototipo: "Ene – Nov 2026". */
export function etiquetaDeRango(clave: Exclude<ClaveRango, 'personalizado'>, hoy = new Date()): string {
  const anio = hoy.getFullYear()
  const mes = MESES[hoy.getMonth()]
  if (clave === 'mes') return `${mes} ${anio}`
  if (clave === 'tres-meses') return `${MESES[new Date(anio, hoy.getMonth() - 2, 1).getMonth()]} – ${mes} ${anio}`
  if (clave === 'anio') return `Ene – ${mes} ${anio}`
  if (clave === 'anio-anterior') return `Ene – Dic ${anio - 1}`
  return `${anio - 4} – ${anio}`
}

export function dinero(valor: number): string {
  return '$' + valor.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

export function dineroExacto(valor: number): string {
  return '$' + valor.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** $34.2k, $1.2M */
export function dineroCorto(valor: number): string {
  if (valor >= 1_000_000) return `$${(valor / 1_000_000).toFixed(1)}M`
  if (valor >= 1_000) return `$${(valor / 1_000).toFixed(1)}k`
  return `$${Math.round(valor)}`
}
