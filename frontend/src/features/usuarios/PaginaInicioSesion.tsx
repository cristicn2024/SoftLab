import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { useSearchParams } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { cerrarSesion, guardarSesion, NOMBRE_DE_ROL, SESION } from '../../compartido/sesion'
import { iniciarSesion, listarSucursales } from './usuariosApi'
import type { Sucursal } from './usuariosApi'
import './usuarios.css'

// HU 7.6 · Inicio de sesión: una cuenta desactivada no puede entrar.

type Problema = { tipo: 'inactiva' } | { tipo: 'error'; mensaje: string } | null

function esCuentaDesactivada(error: unknown): boolean {
  return isAxiosError<{ error?: { tipo?: string } }>(error) && error.response?.data?.error?.tipo === 'CuentaDesactivadaError'
}

export default function PaginaInicioSesion() {
  const [parametros] = useSearchParams()
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [sucursales, setSucursales] = useState<Sucursal[]>([])
  const [branchId, setBranchId] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema>(parametros.get('motivo') === 'inactiva' ? { tipo: 'inactiva' } : null)

  useEffect(() => {
    let vigente = true
    listarSucursales()
      .then((lista) => {
        if (!vigente) return
        setSucursales(lista)
        if (lista.length > 0) setBranchId(String(lista[0].id))
      })
      .catch(() => {
        // Sin sucursales el backend usa la que tenga asignada la cuenta.
      })
    return () => {
      vigente = false
    }
  }, [])

  async function entrar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    if (usuario.trim() === '' || clave === '') {
      setProblema({ tipo: 'error', mensaje: 'Escribe tu usuario y tu contraseña.' })
      return
    }
    setEnviando(true)
    setProblema(null)
    try {
      const sesion = await iniciarSesion(usuario.trim(), clave, branchId === '' ? undefined : Number(branchId))
      guardarSesion({
        usuarioId: sesion.usuarioId,
        usuario: sesion.nombre,
        rol: NOMBRE_DE_ROL[sesion.rol] ?? sesion.rol,
        sucursal: sesion.sucursal,
      })
      // Recarga completa para que todas las pantallas tomen la nueva sesión.
      window.location.assign('/')
    } catch (error) {
      if (esCuentaDesactivada(error)) setProblema({ tipo: 'inactiva' })
      else setProblema({ tipo: 'error', mensaje: mensajeDeError(error) })
      setEnviando(false)
    }
  }

  function salir() {
    cerrarSesion()
    window.location.assign('/login')
  }

  return (
    <div className="us-fondo-login">
      <form className="us-login" onSubmit={entrar} noValidate>
        <span className="us-marca">SoftLab</span>
        <h1>Iniciar sesión</h1>
        <p className="us-ayuda">{SESION.laboratorio}</p>

        {problema?.tipo === 'inactiva' && (
          <div className="us-alerta" role="alert">
            <b>INACTIVA</b>
            <div>
              <strong>Esta cuenta fue desactivada</strong>
              <p>Si es un error, contacta al administrador del laboratorio.</p>
            </div>
          </div>
        )}
        {problema?.tipo === 'error' && (
          <div className="us-alerta" role="alert">
            <b>ERROR</b>
            <div>
              <strong>{problema.mensaje}</strong>
            </div>
          </div>
        )}

        <label className="us-campo">
          <span>Usuario</span>
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" placeholder="nombre.apellido" autoFocus />
        </label>
        <label className="us-campo">
          <span>Contraseña</span>
          <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" />
        </label>
        {sucursales.length > 0 && (
          <div className="us-campo">
            <label htmlFor="sucursal-sesion">Sucursal</label>
            <select id="sucursal-sesion" value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-describedby="sucursal-ayuda">
              {sucursales.map((sucursal) => (
                <option key={sucursal.id} value={sucursal.id}>
                  {sucursal.name}
                </option>
              ))}
            </select>
            <small id="sucursal-ayuda">Solo puedes entrar a las sucursales donde tienes permiso.</small>
          </div>
        )}

        <button type="submit" className="us-boton us-primario us-ancho" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Iniciar sesión'}
        </button>
        <p className="us-ayuda">Entrarás al panel de tu rol y sucursal.</p>
        {SESION.usuarioId > 0 && (
          <button type="button" className="us-enlace" onClick={salir}>
            Cerrar la sesión de {SESION.usuario}
          </button>
        )}
      </form>
    </div>
  )
}
