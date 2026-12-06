import { leerPrecio } from '../catalogo-estudios/formularioEstudio.ts'

export interface EstudioDelCatalogo {
  id: number
  code: string
  name: string
  price: string | number
  status: boolean
  department?: string
}

export interface PerfilDelCatalogo {
  id: number
  code: string
  name: string
  price: string | number
  status: boolean
  tests: { testId: number; test: EstudioDelCatalogo }[]
}

export interface FormularioPerfil {
  code: string
  name: string
  status: boolean
  testIds: number[]
  price: string
}

export const PASO_DATOS = 0
export const PASO_ESTUDIOS = 1
export const PASO_PRECIO = 2
export const PASO_CONFIRMACION = 3

export function formularioVacio(): FormularioPerfil {
  return { code: '', name: '', status: true, testIds: [], price: '' }
}

export function perfilAFormulario(perfil: PerfilDelCatalogo): FormularioPerfil {
  return {
    code: perfil.code,
    name: perfil.name,
    status: perfil.status,
    testIds: perfil.tests.map((t) => t.testId),
    price: `$${Number(perfil.price).toFixed(2)}`,
  }
}

export function alternarEstudio(testIds: number[], id: number): number[] {
  if (testIds.includes(id)) return testIds.filter((actual) => actual !== id)
  return [...testIds, id]
}

/** Suma de los precios de los estudios elegidos, en centavos (para evitar errores de redondeo). */
export function sumaEnCentavos(estudios: EstudioDelCatalogo[], testIds: number[]): number {
  let total = 0
  for (const estudio of estudios) {
    if (testIds.includes(estudio.id)) total += Math.round(Number(estudio.price) * 100)
  }
  return total
}

export function formatoPesos(centavos: number): string {
  return '$' + (centavos / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Busca por clave o nombre, sin importar mayúsculas ni acentos. */
export function filtrarEstudios<T extends { code: string; name: string }>(estudios: T[], busqueda: string): T[] {
  const normalizar = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
  return estudios.filter((estudio) => {
    const texto = normalizar(`${estudio.code} ${estudio.name}`)
    return palabras.every((palabra) => texto.includes(palabra))
  })
}

/** Motivo por el que un paso no está completo, o '' si se puede avanzar. */
export function problemaDePaso(formulario: FormularioPerfil, paso: number): string {
  if (paso === PASO_DATOS) {
    if (formulario.code.trim() === '' || formulario.name.trim() === '') return 'Completa la clave y el nombre del perfil.'
    return ''
  }
  if (paso === PASO_ESTUDIOS) {
    if (formulario.testIds.length === 0) return 'Selecciona al menos un estudio para el perfil.'
    return ''
  }
  if (paso === PASO_PRECIO) {
    const precio = leerPrecio(formulario.price)
    if (!precio.ok) return precio.mensaje.replace('del estudio', 'del perfil')
    return ''
  }
  for (let anterior = PASO_DATOS; anterior < PASO_CONFIRMACION; anterior++) {
    const problema = problemaDePaso(formulario, anterior)
    if (problema !== '') return problema
  }
  return ''
}

/** Cuerpo de POST/PUT /catalogo/profiles (mismo contrato que el formulario anterior). */
export function formularioACuerpo(formulario: FormularioPerfil): Record<string, unknown> | null {
  if (problemaDePaso(formulario, PASO_CONFIRMACION) !== '') return null
  const precio = leerPrecio(formulario.price)
  if (!precio.ok) return null
  return {
    code: formulario.code.trim(),
    name: formulario.name.trim(),
    price: precio.valor,
    status: formulario.status,
    testIds: formulario.testIds,
  }
}
