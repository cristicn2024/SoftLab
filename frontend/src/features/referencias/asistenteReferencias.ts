// Lógica del asistente de rangos de referencia. Las validaciones replican las del servidor
// (backend/src/modules/referencias/referencias.rules.ts) para avisar en el paso correcto
// antes de enviar; el servidor sigue siendo quien decide.

export type TipoRango = 'numeric' | 'qualitative' | 'text'
export type SexoRango = 'M' | 'F' | 'Other' | null
export type UnidadEdad = 'days' | 'months' | 'years'

export interface Rango {
  type: TipoRango
  gender: SexoRango
  ageUnit: UnidadEdad
  minAge: number | null
  maxAge: number | null
  condition: string
  minWeeks: number | null
  maxWeeks: number | null
  low: number | null
  high: number | null
  criticalLow: number | null
  criticalHigh: number | null
  expected: string | null
  display: string
  unit: string
  method: string
}

export const PASO_PARAMETRO = 0
export const PASO_POBLACION = 1
export const PASO_VALORES = 2
export const PASO_VIGENCIA = 3
export const PASO_CONFIRMACION = 4

export const TEXTO_TIPO: Record<TipoRango, string> = { numeric: 'Numérico', qualitative: 'Cualitativo', text: 'Texto abierto' }
export const TEXTO_SEXO: Record<string, string> = { M: 'Masculino', F: 'Femenino', Other: 'Otro' }
const TEXTO_UNIDAD_EDAD: Record<UnidadEdad, string> = { days: 'días', months: 'meses', years: 'años' }

export function rangoVacio(): Rango {
  return {
    type: 'numeric',
    gender: null,
    ageUnit: 'years',
    minAge: 0,
    maxAge: null,
    condition: '',
    minWeeks: null,
    maxWeeks: null,
    low: null,
    high: null,
    criticalLow: null,
    criticalHigh: null,
    expected: null,
    display: '',
    unit: '',
    method: '',
  }
}

/** Al cambiar el tipo se limpian los valores que no aplican (el servidor los rechaza). */
export function cambiarTipo(rango: Rango, tipo: TipoRango): Rango {
  return { ...rango, type: tipo, low: null, high: null, criticalLow: null, criticalHigh: null, expected: tipo === 'qualitative' ? '' : null }
}

/** "Femenino · 18 años o más · embarazo, semanas 0 a 14" */
export function describirPoblacion(rango: Rango): string {
  const partes: string[] = [rango.gender === null ? 'Todos' : TEXTO_SEXO[rango.gender]]
  const unidad = TEXTO_UNIDAD_EDAD[rango.ageUnit]
  const desde = rango.minAge ?? 0
  if (rango.maxAge === null) partes.push(desde === 0 ? 'Todas las edades' : `${desde} ${unidad} o más`)
  else partes.push(`${desde} a ${rango.maxAge} ${unidad}`)
  const condicion = rango.condition.trim()
  if (condicion !== '') {
    if (rango.minWeeks !== null && rango.maxWeeks !== null) partes.push(`${condicion}, semanas ${rango.minWeeks} a ${rango.maxWeeks}`)
    else partes.push(condicion)
  }
  return partes.join(' · ')
}

/** Texto sugerido para "Referencia visible" de un rango numérico: "70 – 99 mg/dL". */
export function sugerirReferencia(rango: Rango): string {
  if (rango.type !== 'numeric' || rango.low === null || rango.high === null) return ''
  return `${rango.low} – ${rango.high}${rango.unit.trim() === '' ? '' : ` ${rango.unit.trim()}`}`
}

function enRango(numero: number): boolean {
  return Number.isFinite(numero) && Math.abs(numero) <= 99999999
}

/** Problema de un solo rango en el paso Población ('' si está bien); no revisa la cobertura entre rangos. */
export function problemaDePoblacionDeRango(rango: Rango): string {
  if (rango.minAge === null) return 'Escribe la edad inicial (0 para desde el nacimiento).'
  for (const valor of [rango.minAge, rango.maxAge, rango.minWeeks, rango.maxWeeks]) {
    if (valor !== null && !enRango(valor)) return 'Revisa las edades y semanas.'
  }
  if (!Number.isInteger(rango.minAge) || rango.minAge < 0) return 'La edad inicial debe ser un número entero desde 0.'
  if (rango.maxAge !== null && (!Number.isInteger(rango.maxAge) || rango.maxAge <= rango.minAge)) return 'La edad final debe ser mayor que la inicial.'
  if (rango.condition.length > 100) return 'La condición especial admite máximo 100 caracteres.'
  if ((rango.minWeeks === null) !== (rango.maxWeeks === null)) return 'Escribe la semana inicial y la final (por ejemplo, 0 a 14), o deja ambas vacías si no aplica.'
  if (rango.minWeeks !== null && rango.maxWeeks !== null) {
    if (rango.condition.trim() === '') return 'Las semanas requieren una condición especial (por ejemplo, embarazo).'
    if (rango.minWeeks < 0 || rango.maxWeeks <= rango.minWeeks) {
      return 'La semana final debe ser mayor que la inicial (por ejemplo, 0 a 14). Si la condición no se mide en semanas, deja ambas vacías.'
    }
  }
  return ''
}

/** Paso Población: cada rango por separado y luego que juntos cubran las edades sin huecos ni traslapes. */
export function problemaDePoblacion(rangos: Rango[]): string {
  if (rangos.length === 0) return 'Agrega al menos un rango.'
  if (rangos.length > 200) return 'Captura máximo 200 rangos.'
  for (let i = 0; i < rangos.length; i++) {
    const problema = problemaDePoblacionDeRango(rangos[i])
    if (problema !== '') return rangos.length === 1 ? problema : `Rango ${i + 1}: ${problema}`
  }

  const grupos = new Map<string, Rango[]>()
  for (const rango of rangos) {
    const clave = JSON.stringify([rango.gender, rango.condition.trim().toLowerCase()])
    const grupo = grupos.get(clave) ?? []
    grupo.push(rango)
    grupos.set(clave, grupo)
  }
  for (const grupo of grupos.values()) {
    if (new Set(grupo.map((rango) => rango.ageUnit)).size !== 1) return 'Usa la misma unidad de edad en los rangos del mismo sexo y condición.'
    const bandas = new Map<string, Rango[]>()
    for (const rango of grupo) {
      const clave = JSON.stringify([rango.minWeeks, rango.maxWeeks])
      const banda = bandas.get(clave) ?? []
      banda.push(rango)
      bandas.set(clave, banda)
    }
    const semanas = [...bandas.values()].map((banda) => banda[0]).sort((a, b) => (a.minWeeks ?? 0) - (b.minWeeks ?? 0))
    for (let i = 1; i < semanas.length; i++) {
      if (semanas[i - 1].maxWeeks !== semanas[i].minWeeks) return 'Hay huecos o traslapes entre las semanas.'
    }
    if (semanas.length > 1 && semanas.some((rango) => rango.minWeeks === null)) return 'Hay semanas traslapadas: todos los rangos de la condición deben indicar semanas.'
    for (const banda of bandas.values()) {
      const ordenada = [...banda].sort((a, b) => (a.minAge ?? 0) - (b.minAge ?? 0))
      const descripcion = describirPoblacion({ ...ordenada[0], minAge: 0, maxAge: null })
      if (ordenada[0].minAge !== 0 || ordenada[ordenada.length - 1].maxAge !== null) {
        return `${descripcion}: cubre las edades desde 0 hasta sin límite (deja vacía la edad final del último rango).`
      }
      for (let i = 1; i < ordenada.length; i++) {
        if (ordenada[i - 1].maxAge !== ordenada[i].minAge) return `${descripcion}: hay huecos o traslapes de edad; cada rango empieza donde termina el anterior.`
      }
    }
  }
  for (const a of rangos) {
    for (const b of rangos) {
      if (a !== b && a.gender === null && b.gender !== null && a.condition.trim().toLowerCase() === b.condition.trim().toLowerCase()) {
        return 'No combines "Todos" con un sexo específico para la misma condición.'
      }
    }
  }
  return ''
}

/** Problema de un solo rango en el paso Valores ('' si está bien). */
export function problemaDeValoresDeRango(rango: Rango): string {
  if (rango.unit.length > 100 || rango.method.length > 100 || rango.display.length > 100) return 'Los textos admiten máximo 100 caracteres.'
  if (rango.type === 'numeric') {
    if (rango.unit.trim() === '') return 'Escribe la unidad de medida.'
    if (rango.low === null || rango.high === null) return 'Escribe el mínimo y el máximo normales.'
    for (const valor of [rango.low, rango.high, rango.criticalLow, rango.criticalHigh]) {
      if (valor !== null && !enRango(valor)) return 'Revisa los límites numéricos.'
    }
    if (rango.low > rango.high) return 'El mínimo no puede ser mayor que el máximo.'
    if (rango.criticalLow !== null && rango.criticalLow >= rango.low) return 'El crítico bajo debe ser menor que el mínimo.'
    if (rango.criticalHigh !== null && rango.criticalHigh <= rango.high) return 'El crítico alto debe ser mayor que el máximo.'
  }
  if (rango.type === 'qualitative' && (rango.expected ?? '').trim() === '') return 'Escribe el resultado esperado.'
  if (rango.type === 'qualitative' && (rango.expected ?? '').length > 100) return 'El resultado esperado admite máximo 100 caracteres.'
  if (rango.display.trim() === '') return 'Escribe la referencia visible que se imprime en el informe.'
  if (rango.method.trim() === '') return 'Escribe el reactivo o método.'
  return ''
}

/** Paso Valores: tipo, límites, resultado esperado, referencia visible y método de cada rango. */
export function problemaDeValores(rangos: Rango[]): string {
  for (let i = 0; i < rangos.length; i++) {
    const problema = problemaDeValoresDeRango(rangos[i])
    if (problema !== '') return rangos.length === 1 ? problema : `Rango ${i + 1}: ${problema}`
  }
  return ''
}

/**
 * Paso Vigencia: vacío significa "ahora". Debe ser ahora o futura y posterior a la versión vigente.
 * fecha viene de un input datetime-local (hora local).
 */
export function problemaDeVigencia(fecha: string, ultimaVersion: string | null, ahora: Date): string {
  if (fecha === '') {
    if (ultimaVersion !== null && new Date(ultimaVersion).getTime() >= ahora.getTime()) {
      return 'Ya hay una versión programada a futuro: elige una fecha posterior a ella.'
    }
    return ''
  }
  const inicio = new Date(fecha)
  if (!Number.isFinite(inicio.getTime())) return 'Escribe una fecha válida.'
  if (inicio.getTime() < ahora.getTime() - 60000) return 'La nueva versión debe comenzar ahora o en el futuro.'
  if (ultimaVersion !== null && inicio.getTime() <= new Date(ultimaVersion).getTime()) return 'La vigencia debe ser posterior a la última versión.'
  return ''
}

/** Rangos tal como los espera el servidor: textos sin espacios sobrantes y expected solo en cualitativos. */
export function rangosParaEnviar(rangos: Rango[]): Rango[] {
  return rangos.map((rango) => ({
    ...rango,
    condition: rango.condition.trim(),
    display: rango.display.trim(),
    unit: rango.unit.trim(),
    method: rango.method.trim(),
    expected: rango.type === 'qualitative' ? (rango.expected ?? '').trim() : null,
  }))
}
