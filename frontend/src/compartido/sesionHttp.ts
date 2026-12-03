import type { AxiosInstance } from 'axios'
import { isAxiosError } from 'axios'
import { cerrarSesion, SESION } from './sesion'

export const RUTA_INICIO_SESION = '/login'

/**
 * HU 7.6 · Bloqueo inmediato.
 * Manda el id de la cuenta en cada petición; si el backend responde que la
 * cuenta fue desactivada, se cierra la sesión y se manda al inicio de sesión.
 */
export function conectarSesion(instancia: AxiosInstance) {
  instancia.interceptors.request.use((config) => {
    if (SESION.usuarioId > 0) config.headers.set('x-user-id', String(SESION.usuarioId))
    return config
  })

  instancia.interceptors.response.use(undefined, (error: unknown) => {
    if (isAxiosError<{ error?: { tipo?: string } }>(error) && error.response?.data?.error?.tipo === 'CuentaDesactivadaError') {
      const estabaEnSesion = SESION.usuarioId > 0
      cerrarSesion()
      if (estabaEnSesion && window.location.pathname !== RUTA_INICIO_SESION) {
        window.location.assign(`${RUTA_INICIO_SESION}?motivo=inactiva`)
      }
    }
    return Promise.reject(error)
  })
}
