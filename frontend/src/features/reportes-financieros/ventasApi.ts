import { api } from '../../compartido/api'
import { SESION } from '../../compartido/sesion'
import type { Agrupacion } from './rangos'

// HU 9.1 · Llamadas al backend (backend/src/modules/reportes-financieros).

export type MetodoDePago = 'cash' | 'card' | 'transfer'

export type FiltrosDeVentas = {
  branchId?: number
  from: string
  to: string
  method?: MetodoDePago
  granularity: Agrupacion
}

export type ReporteFinanciero = {
  laboratorio: string
  generadoEn: string
  filtros: { branchId: number | null; sucursal: string; from: string; to: string; method: MetodoDePago | null; metodo: string; granularity: Agrupacion }
  resumen: {
    ingresos: number
    ordenes: number
    ticketPromedio: number
    saldoPorCobrar: number
    ordenesConSaldo: number
    ingresosAnioAnterior: number
    variacion: number | null
  }
  serie: { clave: string; etiqueta: string; ingresos: number }[]
  metodos: { method: MetodoDePago; etiqueta: string; ordenes: number; ingresos: number; porcentaje: number }[]
  total: { ordenes: number; ingresos: number; porcentaje: number }
  sucursales: { id: number; name: string }[]
}

function encabezados() {
  return {
    'x-user-name': encodeURIComponent(SESION.usuario),
    'x-user-role': encodeURIComponent(SESION.rol),
  }
}

export async function consultarVentas(filtros: FiltrosDeVentas): Promise<ReporteFinanciero> {
  const respuesta = await api.get<ReporteFinanciero>('/reports/finance', { params: filtros, headers: encabezados() })
  return respuesta.data
}

/** Descarga el archivo que arma el backend con los mismos filtros. */
export async function exportarVentas(filtros: FiltrosDeVentas, formato: 'xlsx' | 'pdf'): Promise<void> {
  const respuesta = await api.get<Blob>('/reports/finance/export', {
    params: { ...filtros, format: formato },
    headers: encabezados(),
    responseType: 'blob',
  })
  const url = URL.createObjectURL(respuesta.data)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `ingresos-${filtros.from}-a-${filtros.to}.${formato}`
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}

/** Con responseType blob, el error del backend también llega como Blob: lo leemos para mostrar el mensaje. */
export async function mensajeDeBlob(error: unknown): Promise<string | null> {
  const datos = (error as { response?: { data?: unknown } }).response?.data
  if (!(datos instanceof Blob)) return null
  try {
    const cuerpo = JSON.parse(await datos.text()) as { error?: { mensaje?: string | string[] } }
    const mensaje = cuerpo.error?.mensaje
    if (Array.isArray(mensaje)) return mensaje.join(' ')
    return mensaje ?? null
  } catch {
    return null
  }
}
