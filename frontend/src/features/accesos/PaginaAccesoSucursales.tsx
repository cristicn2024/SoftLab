import { Fragment, useEffect, useState } from 'react'
import { Aviso } from '../../compartido/Aviso'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { useSesionActiva } from '../../compartido/sesionContext'
import { alternarSucursal, filtrarEmpleados, hayCambios, nombreDeSucursal, seleccionDe } from './asignacion'
import { guardarAsignacion, obtenerAccesos } from './servicio'
import type { Empleado, ListaAccesos, Seleccion, Sucursal } from './tipos'
import './accesos.css'

function SucursalesDeEmpleado({ empleado, sucursales }: { empleado: Empleado; sucursales: Sucursal[] }) {
  if (empleado.sucursalIds.length === 0) {
    return <span className="ac-sin-acceso">Sin acceso · no puede iniciar sesión</span>
  }
  return (
    <ul className="ac-chips" aria-label={`Sucursales de ${empleado.nombre}`}>
      {empleado.sucursalIds.map((id) => (
        <li key={id} className={id === empleado.principalId ? 'ac-chip principal' : 'ac-chip'}>
          {nombreDeSucursal(sucursales, id)}
          {id === empleado.principalId && <small> · principal</small>}
        </li>
      ))}
    </ul>
  )
}

interface PropsEditor {
  empleado: Empleado
  sucursales: Sucursal[]
  sucursalDeSesion: number | null
  onGuardado: (empleado: Empleado) => void
  onCancelar: () => void
}

function EditorDeAcceso({ empleado, sucursales, sucursalDeSesion, onGuardado, onCancelar }: PropsEditor) {
  const [seleccion, setSeleccion] = useState<Seleccion>(() => seleccionDe(empleado))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const cambio = hayCambios(empleado, seleccion)

  async function guardar() {
    setGuardando(true)
    setError('')
    try {
      onGuardado(await guardarAsignacion(empleado.id, seleccion))
    } catch (e) {
      setError(mensajeDeError(e))
      setGuardando(false)
    }
  }

  return (
    <div className="ac-editor">
      <fieldset disabled={guardando}>
        <legend>Sucursales donde {empleado.nombre} puede iniciar sesión y registrar datos</legend>
        <ul className="ac-opciones">
          {sucursales.map((sucursal) => {
            const marcada = seleccion.sucursalIds.includes(sucursal.id)
            const bloqueada = sucursal.id === sucursalDeSesion && marcada
            return (
              <li key={sucursal.id}>
                <label className="ac-opcion">
                  <input
                    type="checkbox"
                    checked={marcada}
                    disabled={bloqueada}
                    onChange={() => setSeleccion((actual) => alternarSucursal(actual, sucursal.id))}
                  />
                  {sucursal.name}
                  {bloqueada && <small className="ac-secundario"> (tu sesión activa)</small>}
                </label>
                {marcada && (
                  <label className="ac-principal">
                    <input
                      type="radio"
                      name={`principal-${empleado.id}`}
                      checked={seleccion.principalId === sucursal.id}
                      onChange={() => setSeleccion((actual) => ({ ...actual, principalId: sucursal.id }))}
                      aria-label={`Marcar ${sucursal.name} como principal`}
                    />
                    Principal
                  </label>
                )}
              </li>
            )
          })}
        </ul>
      </fieldset>

      {seleccion.sucursalIds.length === 0 && (
        <p className="ac-advertencia" role="note">
          Sin sucursales, este empleado no podrá iniciar sesión en ninguna clínica.
        </p>
      )}
      {seleccion.sucursalIds.length > 1 && (
        <p className="ac-secundario">Al iniciar sesión elegirá en cuál de estas sucursales va a trabajar.</p>
      )}
      {error !== '' && (
        <p className="ac-error" role="alert">
          {error}
        </p>
      )}

      <div className="ac-acciones">
        <button type="button" className="ac-boton primario" disabled={!cambio || guardando} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar acceso'}
        </button>
        <button type="button" className="ac-boton" disabled={guardando} onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

export default function PaginaAccesoSucursales() {
  const sesion = useSesionActiva()
  const [lista, setLista] = useState<ListaAccesos | null>(null)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todas')
  const [editando, setEditando] = useState<number | null>(null)
  const [aviso, setAviso] = useState<{ id: number; mensaje: string } | null>(null)

  useEffect(() => {
    let activo = true
    obtenerAccesos()
      .then((datos) => {
        if (activo) setLista(datos)
      })
      .catch((e: unknown) => {
        if (activo) setError(mensajeDeError(e))
      })
    return () => {
      activo = false
    }
  }, [])

  function alGuardar(actualizado: Empleado) {
    setLista((actual) =>
      actual === null
        ? actual
        : { ...actual, empleados: actual.empleados.map((e) => (e.id === actualizado.id ? actualizado : e)) },
    )
    setEditando(null)
    setAviso((previo) => ({ id: (previo?.id ?? 0) + 1, mensaje: `Acceso de ${actualizado.nombre} actualizado.` }))
  }

  if (lista === null && error === '') {
    return (
      <main className="ac-pagina">
        <Cargando mensaje="Cargando accesos por sucursal…" />
      </main>
    )
  }

  const visibles = lista === null ? [] : filtrarEmpleados(lista.empleados, busqueda, filtro)
  const sinAcceso = lista === null ? 0 : lista.empleados.filter((e) => e.sucursalIds.length === 0).length

  return (
    <main className="ac-pagina">
      <p className="ac-migas">Administración / Acceso por sucursal</p>
      <div>
        <h1>Acceso por sucursal</h1>
        <p className="ac-secundario">
          Elige en qué sucursales puede iniciar sesión y registrar datos cada empleado. Los cambios aplican de inmediato,
          también a las sesiones abiertas.
        </p>
      </div>

      {error !== '' && (
        <div className="ac-error" role="alert">
          <b>ERROR</b> <strong>{error}</strong>
        </div>
      )}

      {lista !== null && (
        <section className="ac-tarjeta" aria-label="Empleados y sucursales">
          <div className="ac-filtros">
            <input
              className="ac-control"
              type="search"
              placeholder="Buscar por nombre o correo"
              aria-label="Buscar por nombre o correo"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <select className="ac-control ac-selector" aria-label="Filtrar por sucursal" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="todas">Todas las sucursales</option>
              {lista.sucursales.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
              <option value="sin-acceso">Sin acceso</option>
            </select>
          </div>

          <table className="ac-tabla">
            <thead>
              <tr>
                <th>EMPLEADO</th>
                <th className="col-rol">ROL</th>
                <th>SUCURSALES PERMITIDAS</th>
                <th className="col-accion">
                  <span className="ac-oculto">ACCIÓN</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((empleado) => (
                <Fragment key={empleado.id}>
                  <tr className={editando === empleado.id ? 'ac-fila-activa' : undefined}>
                    <td>
                      <strong>{empleado.nombre}</strong>
                      {!empleado.activo && <span className="ac-inactiva">Cuenta inactiva</span>}
                      <div className="ac-secundario">{empleado.correo}</div>
                    </td>
                    <td>{empleado.rol}</td>
                    <td>
                      <SucursalesDeEmpleado empleado={empleado} sucursales={lista.sucursales} />
                    </td>
                    <td>
                      {editando !== empleado.id && (
                        <button
                          type="button"
                          className="ac-boton"
                          onClick={() => setEditando(empleado.id)}
                          aria-label={`Editar acceso de ${empleado.nombre}`}
                        >
                          Editar acceso
                        </button>
                      )}
                    </td>
                  </tr>
                  {editando === empleado.id && (
                    <tr className="ac-fila-editor">
                      <td colSpan={4}>
                        <EditorDeAcceso
                          empleado={empleado}
                          sucursales={lista.sucursales}
                          sucursalDeSesion={empleado.id === sesion.usuarioId ? sesion.sucursalId : null}
                          onGuardado={alGuardar}
                          onCancelar={() => setEditando(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={4} className="ac-vacio">
                    No hay empleados con esos filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="ac-pie">
            Mostrando {visibles.length} de {lista.empleados.length} empleados
            {sinAcceso > 0 && <span className="ac-sin-acceso"> · {sinAcceso} sin acceso</span>}
          </div>
        </section>
      )}

      {aviso !== null && <Aviso key={aviso.id} mensaje={aviso.mensaje} />}
    </main>
  )
}
