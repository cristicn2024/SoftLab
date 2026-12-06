import { api } from '../../services/api'

export type FiltroEntrega = 'pendientes' | 'entregadas' | 'todas'
export type EstadoEntrega = 'lista' | 'en_proceso' | 'entregada'

interface OrdenPorEntregarApi {
  id: number
  folio: string | null
  createdAt: string
  patientName: string
  totalItems: number
  validatedItems: number
  balance: string
  deliveredAt: string | null
  state: EstadoEntrega
}

export interface OrdenPorEntregar {
  id: number
  folio: string
  paciente: string
  fecha: string
  estudios: number
  validados: number
  /** Saldo pendiente en pesos. */
  saldo: number
  entregada: string | null
  estado: EstadoEntrega
}

function fechaHora(fecha: string): string {
  return new Date(fecha).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function formatoPesos(pesos: number): string {
  return '$' + pesos.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// Órdenes de la sucursal activa para la pantalla de entrega; las listas para entregar vienen primero.
export async function listarOrdenesPorEntregar(busqueda: string, filtro: FiltroEntrega): Promise<OrdenPorEntregar[]> {
  const respuesta = await api.get<OrdenPorEntregarApi[]>('/reports/orders', { params: { q: busqueda, estado: filtro } })
  return respuesta.data.map((orden) => ({
    id: orden.id,
    folio: orden.folio ?? `#${orden.id}`,
    paciente: orden.patientName,
    fecha: fechaHora(orden.createdAt),
    estudios: orden.totalItems,
    validados: orden.validatedItems,
    saldo: Number(orden.balance),
    entregada: orden.deliveredAt === null ? null : fechaHora(orden.deliveredAt),
    estado: orden.state,
  }))
}
