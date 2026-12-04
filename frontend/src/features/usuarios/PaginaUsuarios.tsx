import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { MensajeError } from '../../compartido/MensajeError'
import { SESION } from '../../compartido/sesion'
import { nombreDeRol, ultimoAcceso } from './formatoUsuarios'
import { listarUsuarios, reactivarUsuario } from './usuariosApi'
import type { ListaDeUsuarios, UsuarioEnLista } from './usuariosApi'
import './usuarios.css'

// HU 7.6 · Lista de cuentas con su estatus. Desactivar no borra: bloquea el acceso.

export type AvisoDeEstatus = { tipo: 'desactivado' | 'reactivado' | 'creado'; usuario: string; correo?: string }

const TEXTO_AVISO: Record<AvisoDeEstatus['tipo'], { titulo: string; detalle: string }> = {
  desactivado: {
    titulo: 'desactivado',
    detalle: 'Su inicio de sesión quedó bloqueado de inmediato. Su historial de acciones se conserva intacto para auditorías.',
  },
  reactivado: {
    titulo: 'reactivado',
    detalle: 'Ya puede volver a iniciar sesión. El movimiento quedó registrado en la bitácora.',
  },
  creado: {
    titulo: 'creado',
    detalle: 'Ya puede iniciar sesión con su usuario y verá solo los módulos de su rol.',
  },
}

function PanelReactivar({ usuario, enviando, onConfirmar, onCerrar }: {
  usuario: UsuarioEnLista
  enviando: boolean
  onConfirmar: (motivo: string) => void
  onCerrar: () => void
}) {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')

  function confirmar() {
    if (motivo.trim() === '') {
      setError('El motivo es obligatorio.')
      return
    }
    onConfirmar(motivo.trim())
  }

  return (
    <div className="us-panel" role="dialog" aria-label="Reactivar usuario">
      <h3>Reactivar a {usuario.fullName}</h3>
      <p className="us-ayuda">Podrá volver a iniciar sesión. El movimiento queda en la bitácora.</p>
      <label className="us-campo">
        <span>Motivo</span>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. regresó a laborar en el laboratorio" autoFocus />
      </label>
      {error !== '' && <p className="us-texto-error">{error}</p>}
      <div className="us-acciones">
        <button type="button" className="us-boton us-primario" onClick={confirmar} disabled={enviando}>
          {enviando ? 'Reactivando…' : 'Reactivar usuario'}
        </button>
        <button type="button" className="us-boton" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

export default function PaginaUsuarios() {
  const navigate = useNavigate()
  const location = useLocation()
  const [lista, setLista] = useState<ListaDeUsuarios | null>(null)
  const [errorCarga, setErrorCarga] = useState('')
  const [errorAccion, setErrorAccion] = useState('')
  const [reactivando, setReactivando] = useState<UsuarioEnLista | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<AvisoDeEstatus | null>((location.state as { aviso?: AvisoDeEstatus } | null)?.aviso ?? null)

  useEffect(() => {
    let vigente = true
    listarUsuarios()
      .then((datos) => {
        if (vigente) setLista(datos)
      })
      .catch((error: unknown) => {
        if (vigente) setErrorCarga(mensajeDeError(error))
      })
    return () => {
      vigente = false
    }
  }, [])

  async function reactivar(motivo: string) {
    if (reactivando === null) return
    setEnviando(true)
    setErrorAccion('')
    try {
      await reactivarUsuario(reactivando.id, motivo)
      setLista(await listarUsuarios())
      setAviso({ tipo: 'reactivado', usuario: reactivando.username })
      setReactivando(null)
    } catch (error) {
      setErrorAccion(mensajeDeError(error))
    } finally {
      setEnviando(false)
    }
  }

  if (errorCarga !== '') {
    return (
      <main className="sl-pagina">
        <div className="sl-migas">Administración / Usuarios</div>
        <h1>Usuarios</h1>
        <MensajeError mensaje={errorCarga} />
      </main>
    )
  }

  if (lista === null) {
    return (
      <main className="sl-pagina">
        <Cargando mensaje="Cargando usuarios…" />
      </main>
    )
  }

  const filas = lista.usuarios.map((usuario) => {
    const esUnoMismo = SESION.usuarioId > 0 && SESION.usuarioId === usuario.id
    return (
      <tr key={usuario.id}>
        <td>{usuario.fullName}</td>
        <td className="us-mono">{usuario.username}</td>
        <td>{usuario.roleName ?? nombreDeRol(usuario.role)}</td>
        <td>{usuario.branchName}</td>
        <td>
          {usuario.isActive ? <span className="us-estatus">Activo</span> : <span className="us-estatus us-inactivo">Inactivo</span>}
        </td>
        <td>{ultimoAcceso(usuario.lastLoginAt)}</td>
        <td className="us-acciones-fila">
          {usuario.isActive ? (
            <button
              type="button"
              className="us-boton us-chico"
              disabled={esUnoMismo}
              title={esUnoMismo ? 'No puedes desactivar tu propia cuenta' : undefined}
              onClick={() => navigate(`/administracion/usuarios/${usuario.id}/desactivar`)}
            >
              Desactivar
            </button>
          ) : (
            <button
              type="button"
              className="us-boton us-chico"
              onClick={() => {
                setErrorAccion('')
                setReactivando(usuario)
              }}
            >
              Reactivar
            </button>
          )}
        </td>
      </tr>
    )
  })

  return (
    <main className="sl-pagina">
      <div className="sl-migas">Administración / Usuarios</div>

      {aviso !== null && (
        <div className="us-exito" role="status">
          <span className="us-palomita" aria-hidden="true">✓</span>
          <div>
            <strong>
              Usuario {TEXTO_AVISO[aviso.tipo].titulo} · {aviso.usuario}
            </strong>
            <p>
              {TEXTO_AVISO[aviso.tipo].detalle}
              {aviso.correo ? ` También puede entrar con el correo ${aviso.correo}.` : ''}
            </p>
          </div>
        </div>
      )}

      <h1>Usuarios</h1>
      <p className="sl-subtitulo">Cada cuenta ve solo los módulos de su rol y opera en las sucursales asignadas.</p>
      <button type="button" className="us-boton us-primario" onClick={() => navigate('/administracion/usuarios/nuevo')}>
        Nuevo usuario
      </button>

      <div className="us-conteo">
        <b>{lista.total} usuarios</b>
        <span className="us-chip">
          {lista.activos} de {lista.total} usuarios activos
        </span>
      </div>

      {errorAccion !== '' && <MensajeError mensaje={errorAccion} />}

      <div className="us-tarjeta">
        <table className="us-tabla">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Usuario</th>
              <th>Rol</th>
              <th>Sucursales</th>
              <th>Estatus</th>
              <th>Último acceso</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>{filas}</tbody>
        </table>
      </div>

      {reactivando !== null && (
        <PanelReactivar usuario={reactivando} enviando={enviando} onConfirmar={reactivar} onCerrar={() => setReactivando(null)} />
      )}

      <p className="us-ayuda">Desactivar no borra la cuenta: bloquea el acceso y conserva su historial.</p>
    </main>
  )
}
