import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { MensajeError } from '../../compartido/MensajeError'
import { listarRoles } from '../../services/roles'
import type { Rol } from '../../services/roles'
import { validarFormulario } from './formatoUsuarios'
import type { DatosDelFormulario, ErroresDelFormulario } from './formatoUsuarios'
import { crearUsuario, listarSucursales, listarUsuarios } from './usuariosApi'
import type { Sucursal } from './usuariosApi'
import './usuarios.css'

// HU 7.2 · Alta de usuario: datos de acceso y rol personalizado (HU 7.1).

const PERMISO_ADMINISTRACION = 'administracion.usuarios_roles'
const VACIO: DatosDelFormulario = { nombre: '', usuario: '', clave: '', confirmar: '', roleId: '', branchId: '' }

export default function PaginaNuevoUsuario() {
  const navigate = useNavigate()
  const [roles, setRoles] = useState<Rol[] | null>(null)
  const [sucursales, setSucursales] = useState<Sucursal[]>([])
  const [usuariosExistentes, setUsuariosExistentes] = useState<string[]>([])
  const [errorCarga, setErrorCarga] = useState('')
  const [datos, setDatos] = useState<DatosDelFormulario>(VACIO)
  const [errores, setErrores] = useState<ErroresDelFormulario>({})
  const [errorServidor, setErrorServidor] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let vigente = true
    Promise.all([listarRoles(), listarSucursales(), listarUsuarios().catch(() => null)])
      .then(([listaRoles, listaSucursales, listaUsuarios]) => {
        if (!vigente) return
        setRoles(listaRoles)
        setSucursales(listaSucursales)
        setUsuariosExistentes(listaUsuarios?.usuarios.map((usuario) => usuario.username) ?? [])
      })
      .catch((error: unknown) => {
        if (vigente) setErrorCarga(mensajeDeError(error))
      })
    return () => {
      vigente = false
    }
  }, [])

  const rolElegido = roles?.find((rol) => String(rol.id) === datos.roleId) ?? null
  const rolEsAdministrador = rolElegido?.permissions.includes(PERMISO_ADMINISTRACION) ?? false

  function cambiar(campo: keyof DatosDelFormulario, valor: string) {
    setDatos((actuales) => ({ ...actuales, [campo]: valor }))
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }))
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    const encontrados = validarFormulario(datos, rolEsAdministrador, usuariosExistentes)
    setErrores(encontrados)
    if (Object.keys(encontrados).length > 0) return

    setEnviando(true)
    setErrorServidor('')
    try {
      const creado = await crearUsuario({
        nombre: datos.nombre.trim(),
        usuario: datos.usuario.trim().toLowerCase(),
        clave: datos.clave,
        roleId: Number(datos.roleId),
        branchId: rolEsAdministrador || datos.branchId === '' ? undefined : Number(datos.branchId),
      })
      navigate('/administracion/usuarios', { state: { aviso: { tipo: 'creado', usuario: creado.username, correo: creado.email } } })
    } catch (error) {
      setErrorServidor(mensajeDeError(error))
    } finally {
      setEnviando(false)
    }
  }

  if (errorCarga !== '') {
    return (
      <main className="sl-pagina">
        <div className="sl-migas">Administración / Usuarios / Nuevo</div>
        <h1>Nuevo usuario</h1>
        <MensajeError mensaje={errorCarga} />
      </main>
    )
  }
  if (roles === null) {
    return (
      <main className="sl-pagina">
        <Cargando mensaje="Cargando roles…" />
      </main>
    )
  }

  return (
    <main className="sl-pagina">
      <div className="sl-migas">Administración / Usuarios / Nuevo</div>
      <h1>Nuevo usuario</h1>
      <p className="sl-subtitulo">La cuenta verá solo los módulos que permite el rol que le asignes.</p>

      {errorServidor !== '' && <MensajeError mensaje={errorServidor} />}

      <form className="us-tarjeta us-formulario" onSubmit={guardar} noValidate>
        <label className="us-campo">
          <span>Nombre completo</span>
          <input value={datos.nombre} onChange={(e) => cambiar('nombre', e.target.value)} autoFocus />
          {errores.nombre && <small className="us-texto-error">{errores.nombre}</small>}
        </label>

        <label className="us-campo">
          <span>Usuario</span>
          <input value={datos.usuario} onChange={(e) => cambiar('usuario', e.target.value)} placeholder="mariana.torres" autoComplete="off" />
          {errores.usuario && <small className="us-texto-error">{errores.usuario}</small>}
        </label>

        <label className="us-campo">
          <span>Contraseña</span>
          <input type="password" value={datos.clave} onChange={(e) => cambiar('clave', e.target.value)} autoComplete="new-password" />
          {errores.clave && <small className="us-texto-error">{errores.clave}</small>}
        </label>

        <label className="us-campo">
          <span>Confirmar contraseña</span>
          <input type="password" value={datos.confirmar} onChange={(e) => cambiar('confirmar', e.target.value)} autoComplete="new-password" />
          {errores.confirmar && <small className="us-texto-error">{errores.confirmar}</small>}
        </label>

        <label className="us-campo">
          <span>Rol</span>
          <select value={datos.roleId} onChange={(e) => cambiar('roleId', e.target.value)}>
            <option value="">Selecciona un rol</option>
            {roles.map((rol) => (
              <option key={rol.id} value={rol.id}>
                {rol.name}
              </option>
            ))}
          </select>
          {errores.roleId && <small className="us-texto-error">{errores.roleId}</small>}
        </label>

        {rolElegido !== null && (
          <p className="us-ayuda">
            {rolEsAdministrador
              ? 'Este rol administra el sistema y opera en todas las sucursales.'
              : `Con este rol verá ${rolElegido.permissions.length} ${rolElegido.permissions.length === 1 ? 'submódulo' : 'submódulos'}.`}
          </p>
        )}

        {!rolEsAdministrador && (
          <label className="us-campo">
            <span>Sucursal</span>
            <select value={datos.branchId} onChange={(e) => cambiar('branchId', e.target.value)}>
              <option value="">Selecciona una sucursal</option>
              {sucursales.map((sucursal) => (
                <option key={sucursal.id} value={sucursal.id}>
                  {sucursal.name}
                </option>
              ))}
            </select>
            {errores.branchId && <small className="us-texto-error">{errores.branchId}</small>}
          </label>
        )}

        <div className="us-acciones">
          <button type="submit" className="us-boton us-primario" disabled={enviando}>
            {enviando ? 'Creando…' : 'Crear usuario'}
          </button>
          <button type="button" className="us-boton" onClick={() => navigate('/administracion/usuarios')}>
            Cancelar
          </button>
        </div>
      </form>
    </main>
  )
}
