import { api } from '../../compartido/api'
import type { EstudioCatalogo, LaboratorioExterno, ListaExternos } from './tipos'

export async function obtenerEstudio(id: number): Promise<EstudioCatalogo | null> {
  const respuesta = await api.get<{ studies: EstudioCatalogo[] }>('/catalogo')
  for (const estudio of respuesta.data.studies) {
    if (estudio.id === id) return estudio
  }
  return null
}

export async function obtenerLaboratorios(): Promise<LaboratorioExterno[]> {
  const respuesta = await api.get<LaboratorioExterno[]>('/externos/laboratorios')
  return respuesta.data
}

export async function guardarEstudio(id: number, cuerpo: Record<string, unknown>): Promise<void> {
  await api.put(`/catalogo/studies/${id}`, cuerpo)
}

export async function obtenerExternos(q: string, laboratorio: string, estatus: string): Promise<ListaExternos> {
  const respuesta = await api.get<ListaExternos>('/externos/estudios', {
    params: { q, laboratorio, estatus },
  })
  return respuesta.data
}

export async function crearEstudio(cuerpo: Record<string, unknown>): Promise<EstudioCatalogo> {
  const respuesta = await api.post<EstudioCatalogo>('/catalogo/studies', cuerpo)
  return respuesta.data
}
