import { api } from '../../compartido/api'
import type { EstudioDelCatalogo, PerfilDelCatalogo } from './formularioPerfil'

export async function obtenerCatalogo(): Promise<{ studies: EstudioDelCatalogo[]; profiles: PerfilDelCatalogo[] }> {
  const respuesta = await api.get<{ studies: EstudioDelCatalogo[]; profiles: PerfilDelCatalogo[] }>('/catalogo')
  return respuesta.data
}

export async function crearPerfil(cuerpo: Record<string, unknown>): Promise<PerfilDelCatalogo> {
  const respuesta = await api.post<PerfilDelCatalogo>('/catalogo/profiles', cuerpo)
  return respuesta.data
}

export async function guardarPerfil(id: number, cuerpo: Record<string, unknown>): Promise<void> {
  await api.put(`/catalogo/profiles/${id}`, cuerpo)
}
