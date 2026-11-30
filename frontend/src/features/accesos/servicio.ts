import { api } from '../../compartido/api'
import type { Empleado, ListaAccesos, Seleccion } from './tipos'

export async function obtenerAccesos(): Promise<ListaAccesos> {
  const respuesta = await api.get<ListaAccesos>('/accesos/sucursales')
  return respuesta.data
}

export async function guardarAsignacion(empleadoId: number, seleccion: Seleccion): Promise<Empleado> {
  const respuesta = await api.put<Empleado>(`/accesos/usuarios/${empleadoId}/sucursales`, seleccion)
  return respuesta.data
}
