import { api } from '../../compartido/api'
import { parametrosDeFiltro } from './bitacora'
import type { FiltroBitacora, Integridad, PaginaBitacora, RegistroBitacora } from './tipos'

export async function obtenerBitacora(filtro: FiltroBitacora): Promise<PaginaBitacora> {
  const respuesta = await api.get<PaginaBitacora>('/auditoria', { params: parametrosDeFiltro(filtro) })
  return respuesta.data
}

/** Todas las páginas que cumplen el filtro, para exportarlas. */
export async function obtenerTodaLaBitacora(filtro: FiltroBitacora): Promise<RegistroBitacora[]> {
  const registros: RegistroBitacora[] = []
  for (let pagina = 1; ; pagina++) {
    const datos = await obtenerBitacora({ ...filtro, pagina })
    registros.push(...datos.registros)
    if (pagina >= datos.paginas) return registros
  }
}

export async function verificarIntegridad(): Promise<Integridad> {
  const respuesta = await api.get<Integridad>('/auditoria/integridad')
  return respuesta.data
}
