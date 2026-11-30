import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import {
  detalleDe,
  estadoDeIntegridad,
  etiquetaRol,
  fechaYHora,
  FILTRO_INICIAL,
  horaExacta,
  PERIODOS,
  textoDeIntegridad,
  textoDePie,
  TIPOS_DE_ACCION,
} from './bitacora'
import { exportarBitacoraPdf } from './exportarPdf'
import { obtenerBitacora, obtenerTodaLaBitacora, verificarIntegridad } from './servicio'
import type { FiltroBitacora, Integridad, PaginaBitacora as Pagina, Periodo, RegistroBitacora } from './tipos'
import './bitacora.css'

/**
 * Solo aparece si algo anda mal: la cadena fue alterada o la base no tiene los triggers.
 * Con la bitácora íntegra la pantalla queda como el prototipo.
 */
function AlertaIntegridad({ integridad, verificando, onVerificar }: {
  integridad: Integridad | null
  verificando: boolean
  onVerificar: () => void
}) {
  if (integridad === null) return null
  const estado = estadoDeIntegridad(integridad)
  if (estado === 'integra') return null
  return (
    <div className={`bt-integridad ${estado === 'alterada' ? 'critica' : 'alerta'}`} role="status" aria-label="Integridad de la bitácora">
      <b>{estado === 'alterada' ? 'ALTERADA' : 'SIN PROTECCIÓN'}</b>
      <div>
        <strong>{textoDeIntegridad(integridad)}</strong>
      </div>
      <button type="button" className="outline" disabled={verificando} onClick={onVerificar}>
        Verificar de nuevo
      </button>
    </div>
  )
}

function Fila({ registro }: { registro: RegistroBitacora }) {
  return (
    <tr>
      <td className="mono bt-fecha" title={horaExacta(registro.fecha)}>
        {fechaYHora(registro.fecha)}
      </td>
      <td className="mono" title={`${registro.usuario} · ${etiquetaRol(registro.rol)}`}>
        {registro.cuenta}
      </td>
      <td>{registro.sucursal ?? <span className="muted">Sin sucursal</span>}</td>
      <td>{registro.accion}</td>
      <td>{detalleDe(registro)}</td>
    </tr>
  )
}

export default function PaginaBitacora() {
  const [busqueda, setBusqueda] = useSearchParams()
  const orden = busqueda.get('orden') ?? ''
  // Desde una orden se quiere todo su historial, no solo lo de hoy.
  const [filtro, setFiltro] = useState<FiltroBitacora>(() => ({ ...FILTRO_INICIAL, periodo: orden !== '' ? 'todo' : 'hoy' }))
  const [pagina, setPagina] = useState<Pagina | null>(null)
  const [error, setError] = useState('')
  const [integridad, setIntegridad] = useState<Integridad | null>(null)
  const [verificando, setVerificando] = useState(true)
  const [vueltaDeVerificacion, setVueltaDeVerificacion] = useState(0)
  const [exportando, setExportando] = useState(false)
  const [errorExportar, setErrorExportar] = useState('')

  useEffect(() => {
    let activo = true
    obtenerBitacora({ ...filtro, orden })
      .then((datos) => {
        if (!activo) return
        setPagina(datos)
        setError('')
      })
      .catch((e: unknown) => {
        if (activo) setError(mensajeDeError(e))
      })
    return () => {
      activo = false
    }
  }, [filtro, orden])

  useEffect(() => {
    let activo = true
    verificarIntegridad()
      .then((datos) => {
        if (activo) setIntegridad(datos)
      })
      .catch(() => {
        // Sin permiso o sin conexión: el error ya se muestra con la tabla.
      })
      .finally(() => {
        if (activo) setVerificando(false)
      })
    return () => {
      activo = false
    }
  }, [vueltaDeVerificacion])

  function cambiar(cambios: Partial<FiltroBitacora>) {
    setFiltro({ ...filtro, ...cambios, pagina: cambios.pagina ?? 1 })
  }

  function quitarOrden() {
    const siguiente = new URLSearchParams(busqueda)
    siguiente.delete('orden')
    setBusqueda(siguiente)
    setFiltro({ ...filtro, pagina: 1 })
  }

  function verificar() {
    setVerificando(true)
    setVueltaDeVerificacion(vueltaDeVerificacion + 1)
  }

  async function exportar() {
    if (exportando) return
    setExportando(true)
    setErrorExportar('')
    try {
      const filtroActual = { ...filtro, orden }
      const registros = await obtenerTodaLaBitacora(filtroActual)
      await exportarBitacoraPdf(registros, filtroActual)
    } catch (e) {
      setErrorExportar(mensajeDeError(e))
    } finally {
      setExportando(false)
    }
  }

  const opcionesUsuario: ReactNode[] = []
  const opcionesSucursal: ReactNode[] = []
  const filas: ReactNode[] = []
  if (pagina !== null) {
    for (const usuario of pagina.usuarios) opcionesUsuario.push(<option key={usuario} value={usuario}>{usuario}</option>)
    for (const sucursal of pagina.sucursales) opcionesSucursal.push(<option key={sucursal} value={sucursal}>{sucursal}</option>)
    for (const registro of pagina.registros) filas.push(<Fila key={registro.id} registro={registro} />)
  }

  return (
    <main className="content bt-pagina">
      <div className="crumb">Administración / Bitácora de auditoría</div>
      <header className="bt-encabezado">
        <div>
          <h1>Bitácora de auditoría</h1>
          <p className="subtitle">Registro inviolable de las acciones importantes: nadie puede editarlo ni borrarlo.</p>
        </div>
        <button type="button" className="outline bt-exportar" disabled={pagina === null || exportando} onClick={() => void exportar()}>
          {exportando ? 'Exportando…' : 'Exportar'}
        </button>
      </header>

      <AlertaIntegridad integridad={integridad} verificando={verificando} onVerificar={verificar} />

      {(error !== '' || errorExportar !== '') && (
        <div className="range-alert critical" role="alert">
          <b>ERROR</b>
          <div>
            <strong>{error !== '' ? error : `No se pudo exportar: ${errorExportar}`}</strong>
          </div>
        </div>
      )}

      {pagina === null && error === '' && <Cargando mensaje="Cargando bitácora…" />}

      {pagina !== null && (
        <>
          <section className="bt-filtros" aria-label="Filtros de la bitácora">
            <label>
              Usuario
              <select value={filtro.usuario} onChange={(e) => cambiar({ usuario: e.target.value })}>
                <option value="">Todos</option>
                {opcionesUsuario}
              </select>
            </label>
            <label>
              Sucursal
              <select value={filtro.sucursal} onChange={(e) => cambiar({ sucursal: e.target.value })}>
                <option value="">Todas</option>
                {opcionesSucursal}
              </select>
            </label>
            <label>
              Tipo de acción
              <select value={filtro.modulo} onChange={(e) => cambiar({ modulo: e.target.value })}>
                {TIPOS_DE_ACCION.map((tipo) => (
                  <option key={tipo.valor} value={tipo.valor}>
                    {tipo.texto}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Periodo
              <select value={filtro.periodo} onChange={(e) => cambiar({ periodo: e.target.value as Periodo })}>
                {PERIODOS.map((periodo) => (
                  <option key={periodo.valor} value={periodo.valor}>
                    {periodo.texto}
                  </option>
                ))}
              </select>
            </label>
          </section>

          {orden !== '' && (
            <div className="bt-chip">
              <span>Orden {orden}</span>
              <button type="button" aria-label="Quitar filtro de orden" onClick={quitarOrden}>
                ×
              </button>
            </div>
          )}

          <div className="table-wrap bt-tabla-wrap">
            <table className="bt-tabla">
              <thead>
                <tr>
                  <th>FECHA Y HORA</th>
                  <th>USUARIO</th>
                  <th>SUCURSAL</th>
                  <th>ACCIÓN</th>
                  <th>DETALLE</th>
                </tr>
              </thead>
              <tbody>
                {filas}
                {filas.length === 0 && (
                  <tr>
                    <td colSpan={5} className="bt-vacio">
                      No hay acciones registradas con esos filtros.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="bt-pie">
            <span>{textoDePie(pagina.total)}</span>
            {pagina.paginas > 1 && (
              <div className="bt-paginacion">
                <button type="button" className="outline" disabled={filtro.pagina <= 1} onClick={() => cambiar({ pagina: filtro.pagina - 1 })}>
                  Anterior
                </button>
                <span aria-label={`Página ${filtro.pagina} de ${pagina.paginas}`}>
                  {filtro.pagina} / {pagina.paginas}
                </span>
                <button type="button" className="outline" disabled={filtro.pagina >= pagina.paginas} onClick={() => cambiar({ pagina: filtro.pagina + 1 })}>
                  Siguiente
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  )
}
