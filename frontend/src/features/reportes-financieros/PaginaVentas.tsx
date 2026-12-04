import { useEffect, useState } from 'react'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { MensajeError } from '../../compartido/MensajeError'
import { GraficaIngresos } from './GraficaIngresos'
import { dinero, dineroExacto, etiquetaDeRango, PESTANAS, RANGO_POR_AGRUPACION, rangoDe } from './rangos'
import type { Agrupacion, ClaveRango } from './rangos'
import { consultarVentas, exportarVentas, mensajeDeBlob } from './ventasApi'
import type { FiltrosDeVentas, MetodoDePago, ReporteFinanciero } from './ventasApi'
import './ventas.css'

// HU 9.1 · Reportes financieros y de ventas.
// CA 1: gráficas de ventas diarias, semanales, mensuales y anuales.
// CA 2: desglose por método de pago con filtros y exportación a Excel o PDF.

const RANGOS: Exclude<ClaveRango, 'personalizado'>[] = ['mes', 'tres-meses', 'anio', 'anio-anterior', 'cinco-anios']

const METODOS: { valor: '' | MetodoDePago; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'cash', etiqueta: 'Efectivo' },
  { valor: 'card', etiqueta: 'Tarjeta' },
  { valor: 'transfer', etiqueta: 'Transferencia' },
]

function Indicador({ etiqueta, valor, nota, claseNota }: { etiqueta: string; valor: string; nota?: string; claseNota?: string }) {
  return (
    <div className="vt-tarjeta vt-indicador">
      <span>{etiqueta}</span>
      <b>{valor}</b>
      {nota !== undefined && <small className={claseNota}>{nota}</small>}
    </div>
  )
}

export default function PaginaVentas() {
  const inicial = rangoDe('anio')
  const [agrupacion, setAgrupacion] = useState<Agrupacion>('monthly')
  const [claveRango, setClaveRango] = useState<ClaveRango>('anio')
  const [desde, setDesde] = useState(inicial.from)
  const [hasta, setHasta] = useState(inicial.to)
  const [sucursal, setSucursal] = useState('')
  const [metodo, setMetodo] = useState<'' | MetodoDePago>('')

  const [reporte, setReporte] = useState<ReporteFinanciero | null>(null)
  const [sucursales, setSucursales] = useState<{ id: number; name: string }[]>([])
  // Filtros de la última respuesta; si no coinciden con los actuales, se está actualizando.
  const [claveCargada, setClaveCargada] = useState('')
  const [error, setError] = useState('')
  const [errorExportar, setErrorExportar] = useState('')
  const [exportando, setExportando] = useState<'' | 'xlsx' | 'pdf'>('')

  const filtros: FiltrosDeVentas = {
    from: desde,
    to: hasta,
    granularity: agrupacion,
    branchId: sucursal === '' ? undefined : Number(sucursal),
    method: metodo === '' ? undefined : metodo,
  }
  const claveFiltros = JSON.stringify(filtros)
  // CP-9.1-N: un rango invertido ni siquiera se consulta.
  const rangoInvalido = desde > hasta
  const cargando = claveCargada !== claveFiltros && !rangoInvalido

  useEffect(() => {
    let vigente = true
    const consulta = JSON.parse(claveFiltros) as FiltrosDeVentas
    if (consulta.from > consulta.to) return
    consultarVentas(consulta)
      .then((datos) => {
        if (!vigente) return
        setReporte(datos)
        setSucursales(datos.sucursales)
        setError('')
      })
      .catch((causa: unknown) => {
        if (vigente) setError(mensajeDeError(causa))
      })
      .finally(() => {
        if (vigente) setClaveCargada(claveFiltros)
      })
    return () => {
      vigente = false
    }
  }, [claveFiltros])

  function elegirRango(clave: ClaveRango) {
    setClaveRango(clave)
    if (clave === 'personalizado') return
    const rango = rangoDe(clave)
    setDesde(rango.from)
    setHasta(rango.to)
  }

  function elegirPestana(valor: Agrupacion) {
    setAgrupacion(valor)
    elegirRango(RANGO_POR_AGRUPACION[valor])
  }

  async function exportar(formato: 'xlsx' | 'pdf') {
    setExportando(formato)
    setErrorExportar('')
    try {
      await exportarVentas(filtros, formato)
    } catch (causa) {
      setErrorExportar((await mensajeDeBlob(causa)) ?? mensajeDeError(causa))
    } finally {
      setExportando('')
    }
  }

  const pestana = PESTANAS.find((item) => item.valor === agrupacion) ?? PESTANAS[0]
  const nombreSucursal = sucursal === '' ? 'todas las sucursales' : (sucursales.find((item) => String(item.id) === sucursal)?.name ?? '')

  // Solo se muestran datos que corresponden a los filtros actuales (nunca los de una consulta anterior).
  const mostrarReporte = reporte !== null && !rangoInvalido && error === ''
  const sinMovimientos = reporte !== null && reporte.resumen.ingresos === 0 && reporte.resumen.ordenes === 0
  const mensajeError = rangoInvalido ? 'La fecha inicial no puede ser posterior a la final. Corrige el rango para consultar.' : error

  let notaVariacion = 'Sin ingresos el mismo periodo del año anterior'
  let claseVariacion = ''
  if (sinMovimientos) {
    notaVariacion = 'Sin movimientos en este periodo'
  } else if (reporte?.resumen.variacion != null) {
    const { variacion } = reporte.resumen
    notaVariacion = `${variacion > 0 ? '+' : ''}${variacion.toFixed(1)}% vs. mismo periodo ${Number(desde.slice(0, 4)) - 1}`
    claseVariacion = variacion >= 0 ? 'vt-sube' : 'vt-baja'
  }

  return (
    <main className="sl-pagina">
      <div className="sl-migas">Reportes / Ventas</div>

      <div className="vt-encabezado">
        <div>
          <h1>Ventas e ingresos</h1>
          <p className="sl-subtitulo">Flujo de dinero por periodo, sucursal y método de pago.</p>
        </div>
        <div className="vt-exportar">
          <button type="button" className="vt-boton" onClick={() => exportar('xlsx')} disabled={exportando !== '' || !mostrarReporte || cargando}>
            {exportando === 'xlsx' ? 'Exportando…' : 'Exportar a Excel'}
          </button>
          <button type="button" className="vt-boton" onClick={() => exportar('pdf')} disabled={exportando !== '' || !mostrarReporte || cargando}>
            {exportando === 'pdf' ? 'Exportando…' : 'Exportar a PDF'}
          </button>
        </div>
      </div>

      <div className="vt-filtros">
        <div className="vt-campo">
          <label htmlFor="filtro-sucursal">Sucursal</label>
          <select id="filtro-sucursal" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
            <option value="">Todas las sucursales</option>
            {sucursales.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="vt-campo">
          <label htmlFor="filtro-rango">Rango</label>
          <select id="filtro-rango" value={claveRango} onChange={(e) => elegirRango(e.target.value as ClaveRango)}>
            {RANGOS.map((clave) => (
              <option key={clave} value={clave}>
                {etiquetaDeRango(clave)}
              </option>
            ))}
            <option value="personalizado">Personalizado…</option>
          </select>
        </div>
        <div className="vt-campo">
          <label htmlFor="filtro-metodo">Método de pago</label>
          <select id="filtro-metodo" value={metodo} onChange={(e) => setMetodo(e.target.value as '' | MetodoDePago)}>
            {METODOS.map((item) => (
              <option key={item.valor} value={item.valor}>
                {item.etiqueta}
              </option>
            ))}
          </select>
        </div>
      </div>

      {claveRango === 'personalizado' && (
        <div className="vt-filtros vt-fechas">
          <div className="vt-campo">
            <label htmlFor="filtro-desde">Desde</label>
            <input id="filtro-desde" type="date" value={desde} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} />
          </div>
          <div className="vt-campo">
            <label htmlFor="filtro-hasta">Hasta</label>
            <input id="filtro-hasta" type="date" value={hasta} min={desde} onChange={(e) => e.target.value && setHasta(e.target.value)} />
          </div>
        </div>
      )}

      <div className="vt-pestanas" role="tablist" aria-label="Agrupar ventas por">
        {PESTANAS.map((item) => (
          <button
            key={item.valor}
            type="button"
            role="tab"
            aria-selected={item.valor === agrupacion}
            className={item.valor === agrupacion ? 'vt-pestana vt-activa' : 'vt-pestana'}
            onClick={() => elegirPestana(item.valor)}
          >
            {item.etiqueta}
          </button>
        ))}
        {cargando && reporte !== null && <span className="vt-actualizando">Actualizando…</span>}
      </div>

      {mensajeError !== '' && <MensajeError mensaje={mensajeError} />}
      {errorExportar !== '' && <MensajeError mensaje={errorExportar} />}

      {reporte === null && mensajeError === '' && <Cargando mensaje="Cargando ventas…" />}

      {mostrarReporte && sinMovimientos && (
        <p className="vt-vacio" role="status">
          No hay cobros registrados en este periodo con los filtros elegidos.
        </p>
      )}

      {mostrarReporte && (
        <>
          <div className="vt-indicadores">
            <Indicador etiqueta="Ingresos del periodo" valor={dinero(reporte.resumen.ingresos)} nota={notaVariacion} claseNota={claseVariacion} />
            <Indicador etiqueta="Órdenes" valor={reporte.resumen.ordenes.toLocaleString('es-MX')} />
            <Indicador etiqueta="Ticket promedio" valor={dinero(Math.round(reporte.resumen.ticketPromedio))} />
            <Indicador
              etiqueta="Saldo por cobrar"
              valor={dinero(reporte.resumen.saldoPorCobrar)}
              nota={`${reporte.resumen.ordenesConSaldo.toLocaleString('es-MX')} órdenes pendientes`}
            />
          </div>

          <GraficaIngresos titulo={`${pestana.titulo} · ${nombreSucursal}`} puntos={reporte.serie} />

          <div className="vt-tarjeta vt-tabla-contenedor">
            <table className="vt-tabla">
              <thead>
                <tr>
                  <th>Método de pago</th>
                  <th>Órdenes</th>
                  <th>Ingresos</th>
                  <th>% del total</th>
                </tr>
              </thead>
              <tbody>
                {reporte.metodos.map((fila) => (
                  <tr key={fila.method}>
                    <td>{fila.etiqueta}</td>
                    <td className="vt-mono">{fila.ordenes.toLocaleString('es-MX')}</td>
                    <td className="vt-mono">{dineroExacto(fila.ingresos)}</td>
                    <td className="vt-mono">{fila.porcentaje.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="vt-mono">{reporte.total.ordenes.toLocaleString('es-MX')}</td>
                  <td className="vt-mono">{dineroExacto(reporte.total.ingresos)}</td>
                  <td className="vt-mono">{reporte.total.porcentaje}%</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="vt-nota">
            Los ingresos se cuentan por fecha de pago y no incluyen pagos cancelados. Una orden pagada con dos métodos aparece en ambos renglones, pero el total la cuenta una sola vez.
          </p>
        </>
      )}
    </main>
  )
}
