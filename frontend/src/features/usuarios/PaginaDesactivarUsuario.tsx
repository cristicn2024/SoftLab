import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { MensajeError } from '../../compartido/MensajeError'
import { SESION } from '../../compartido/sesion'
import { fechaCorta, nombreDeRol } from './formatoUsuarios'
import type { AvisoDeEstatus } from './PaginaUsuarios'
import { desactivarUsuario, obtenerUsuario } from './usuariosApi'
import type { DetalleDeUsuario } from './usuariosApi'
import './usuarios.css'

// HU 7.6 · Confirmación para desactivar una cuenta, con motivo obligatorio.

export default function PaginaDesactivarUsuario() {
  const { idUsuario } = useParams()
  const id = Number(idUsuario)
  const navigate = useNavigate()

  const [usuario, setUsuario] = useState<DetalleDeUsuario | null>(null)
  const [errorCarga, setErrorCarga] = useState('')
  const [motivo, setMotivo] = useState('')
  const [errorMotivo, setErrorMotivo] = useState('')
  const [errorAccion, setErrorAccion] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let vigente = true
    obtenerUsuario(id)
      .then((datos) => {
        if (vigente) setUsuario(datos)
      })
      .catch((error: unknown) => {
        if (vigente) setErrorCarga(mensajeDeError(error))
      })
    return () => {
      vigente = false
    }
  }, [id])

  async function desactivar(evento: FormEvent) {
    evento.preventDefault()
    if (usuario === null || enviando) return
    if (motivo.trim() === '') {
      setErrorMotivo('El motivo es obligatorio.')
      return
    }
    setErrorMotivo('')
    setErrorAccion('')
    setEnviando(true)
    try {
      await desactivarUsuario(usuario.id, motivo.trim())
      const aviso: AvisoDeEstatus = { tipo: 'desactivado', usuario: usuario.username }
      navigate('/administracion/usuarios', { state: { aviso } })
    } catch (error) {
      setErrorAccion(mensajeDeError(error))
      setEnviando(false)
    }
  }

  if (errorCarga !== '') {
    return (
      <main className="sl-pagina">
        <div className="sl-migas us-migas">
          <Link to="/administracion/usuarios">Administración / Usuarios</Link>
        </div>
        <h1>Desactivar usuario</h1>
        <MensajeError mensaje={errorCarga} />
      </main>
    )
  }

  if (usuario === null) {
    return (
      <main className="sl-pagina">
        <Cargando mensaje="Cargando usuario…" />
      </main>
    )
  }

  const rol = nombreDeRol(usuario.role)
  const esUnoMismo = SESION.usuarioId > 0 && SESION.usuarioId === usuario.id

  return (
    <main className="sl-pagina">
      <div className="sl-migas us-migas">
        <Link to="/administracion/usuarios">Administración / Usuarios</Link> / {usuario.username}
      </div>
      <h1>Desactivar usuario</h1>
      <p className="sl-subtitulo">
        {usuario.fullName} · {rol} · {usuario.branchName}
      </p>

      {usuario.isActive ? (
        <div className="us-confirma">
          <b>CONFIRMA</b>
          <div>
            <strong>{usuario.fullName} ya no podrá iniciar sesión</strong>
            <p>El bloqueo es inmediato. Su historial de acciones y operaciones se conserva para auditorías médico-legales.</p>
          </div>
        </div>
      ) : (
        <div className="us-confirma us-confirma-gris">
          <b>INACTIVA</b>
          <div>
            <strong>Esta cuenta ya está desactivada</strong>
            <p>
              La desactivó {usuario.deactivatedBy ?? 'un administrador'}
              {usuario.deactivatedAt ? ` el ${fechaCorta(usuario.deactivatedAt)}` : ''}. Motivo: {usuario.deactivationReason ?? '—'}.
            </p>
          </div>
        </div>
      )}

      <dl className="us-ficha">
        <div>
          <dt>Usuario</dt>
          <dd>{usuario.username}</dd>
        </div>
        <div>
          <dt>Rol</dt>
          <dd>{rol}</dd>
        </div>
        <div>
          <dt>Sucursales</dt>
          <dd>{usuario.branchName}</dd>
        </div>
        <div>
          <dt>Alta</dt>
          <dd>{fechaCorta(usuario.createdAt)}</dd>
        </div>
        <div>
          <dt>Acciones registradas</dt>
          <dd>{usuario.accionesRegistradas.toLocaleString('es-MX')}</dd>
        </div>
      </dl>

      {errorAccion !== '' && <MensajeError mensaje={errorAccion} />}

      {usuario.isActive && (
        <form onSubmit={desactivar} noValidate>
          <div className="us-campo">
            <label htmlFor="motivo-desactivacion">Motivo</label>
            <input
              id="motivo-desactivacion"
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value)
                setErrorMotivo('')
              }}
              placeholder="Ej. dejó de laborar en el laboratorio"
              maxLength={255}
              aria-invalid={errorMotivo !== ''}
              aria-describedby="motivo-ayuda"
              autoFocus
            />
            <small id="motivo-ayuda">Queda registrado en la bitácora</small>
          </div>
          {errorMotivo !== '' && <p className="us-texto-error">{errorMotivo}</p>}
          {esUnoMismo && <p className="us-texto-error">No puedes desactivar tu propia cuenta.</p>}
          <div className="us-acciones">
            <button type="submit" className="us-boton us-peligro" disabled={enviando || esUnoMismo}>
              {enviando ? 'Desactivando…' : 'Desactivar usuario'}
            </button>
            <button type="button" className="us-boton" onClick={() => navigate('/administracion/usuarios')}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </main>
  )
}
