import { api } from '../../compartido/api'
import { SESION } from '../../compartido/sesion'

// HU 7.6 · Llamadas al backend (backend/src/modules/usuarios).

export type Rol = 'admin' | 'receptionist' | 'chemist' | 'doctor'

export type UsuarioEnLista = {
  id: number
  fullName: string
  username: string
  email: string
  role: Rol
  roleName: string | null
  branchName: string
  isActive: boolean
  lastLoginAt: string | null
  deactivatedAt: string | null
}

export type ListaDeUsuarios = {
  total: number
  activos: number
  usuarios: UsuarioEnLista[]
}

export type DetalleDeUsuario = UsuarioEnLista & {
  createdAt: string
  deactivatedBy: string | null
  deactivationReason: string | null
  accionesRegistradas: number
  historial: { action: 'deactivated' | 'reactivated'; reason: string; performedByName: string; createdAt: string }[]
}

export type SesionIniciada = {
  usuarioId: number
  nombre: string
  usuario: string
  rol: Rol
  branchId: number
  sucursal: string
}

export type Sucursal = { id: number; name: string }

function encabezados() {
  return {
    'x-user-name': encodeURIComponent(SESION.usuario),
    'x-user-role': encodeURIComponent(SESION.rol),
  }
}

export async function listarUsuarios(): Promise<ListaDeUsuarios> {
  const respuesta = await api.get<ListaDeUsuarios>('/users', { headers: encabezados() })
  return respuesta.data
}

// HU 7.2 · Alta de usuario con uno de los roles personalizados de la HU 7.1.
export type NuevoUsuario = {
  nombre: string
  usuario: string
  clave: string
  roleId: number
  branchId?: number
}

export async function crearUsuario(datos: NuevoUsuario): Promise<UsuarioEnLista> {
  const respuesta = await api.post<UsuarioEnLista>('/users', datos, { headers: encabezados() })
  return respuesta.data
}

export async function obtenerUsuario(id: number): Promise<DetalleDeUsuario> {
  const respuesta = await api.get<DetalleDeUsuario>(`/users/${id}`, { headers: encabezados() })
  return respuesta.data
}

export async function desactivarUsuario(id: number, motivo: string): Promise<DetalleDeUsuario> {
  const respuesta = await api.post<DetalleDeUsuario>(`/users/${id}/deactivate`, { reason: motivo }, { headers: encabezados() })
  return respuesta.data
}

export async function reactivarUsuario(id: number, motivo: string): Promise<DetalleDeUsuario> {
  const respuesta = await api.post<DetalleDeUsuario>(`/users/${id}/reactivate`, { reason: motivo }, { headers: encabezados() })
  return respuesta.data
}

/**
 * Todas las sucursales del laboratorio, no solo la de la sesión: el administrador
 * puede dar de alta personal para cualquier sucursal (HU 7.2 + HU 7.3).
 */
export async function listarSucursales(): Promise<Sucursal[]> {
  const respuesta = await api.get<{ sucursales: Sucursal[] }>('/accesos/sucursales')
  return respuesta.data.sucursales
}

export async function iniciarSesion(usuario: string, clave: string, branchId: number | undefined): Promise<SesionIniciada> {
  const respuesta = await api.post<SesionIniciada>('/auth/login', { usuario, clave, branchId })
  return respuesta.data
}
