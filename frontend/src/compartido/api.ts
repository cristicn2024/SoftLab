import axios from 'axios'

const URL_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api'

export const api = axios.create({
  baseURL: URL_BASE,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

// HU 7.6: motivo que se muestra en el inicio de sesión cuando la sesión se cortó.
export const CLAVE_MOTIVO_LOGIN = 'softlab.motivo-login'
const MENSAJE_CUENTA_INACTIVA = 'Esta cuenta fue desactivada'

api.interceptors.response.use(response => response, error => {
  if (error.response?.status === 401) {
    const mensaje = error.response.data?.error?.mensaje
    if (typeof mensaje === 'string' && mensaje.startsWith(MENSAJE_CUENTA_INACTIVA) && error.config?.url !== '/auth/login') {
      try { sessionStorage.setItem(CLAVE_MOTIVO_LOGIN, mensaje) } catch { /* sin almacenamiento: solo no se muestra el motivo */ }
    }
    if (!error.config?.url?.startsWith('/auth/')) window.dispatchEvent(new Event('softlab:sesion-expirada'))
  }
  return Promise.reject(error)
})

type CuerpoDeError = { error?: string | { tipo?: string; mensaje?: string } }

export function mensajeDeError(error: unknown): string {
  if (axios.isAxiosError<CuerpoDeError>(error)) {
    if (error.response === undefined) return 'No se pudo conectar con el servidor.'

    const detalle = error.response.data?.error
    if (typeof detalle === 'string') return detalle
    if (detalle !== undefined && typeof detalle.mensaje === 'string') return detalle.mensaje
  }
  return 'No se pudo completar la operación.'
}
