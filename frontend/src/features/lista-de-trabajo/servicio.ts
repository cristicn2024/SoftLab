import { api } from '../../compartido/api'
import type { EntradaResultado, ListaDeTrabajo, ModificacionResultado, OrdenDeLista, ResultadoModificado } from './tipos'

export async function obtenerLista(): Promise<ListaDeTrabajo> {
  const respuesta = await api.get<ListaDeTrabajo>('/worklist')
  return respuesta.data
}

export async function obtenerOrden(idOrden: number): Promise<OrdenDeLista> {
  const respuesta = await api.get<OrdenDeLista>(`/worklist/orders/${idOrden}`)
  return respuesta.data
}

export async function guardarResultados(idOrden: number, resultados: EntradaResultado[]): Promise<void> {
  await api.post(`/worklist/orders/${idOrden}/results`, { results: resultados })
}

/** HU 7.4 CA3: el backend registra el cambio en la bitácora de auditoría sin pedir nada más. */
export async function modificarResultado(idOrden: number, idResultado: number, cambio: ModificacionResultado): Promise<ResultadoModificado> {
  const respuesta = await api.put<ResultadoModificado>(`/worklist/orders/${idOrden}/results/${idResultado}`, cambio)
  return respuesta.data
}
