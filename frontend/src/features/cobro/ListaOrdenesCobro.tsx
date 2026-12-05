import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cargando } from '../../compartido/Cargando'
import { MensajeError } from '../../compartido/MensajeError'
import { useSesionActiva } from '../../compartido/sesionContext'
import { formatoDinero } from './calculosCobro'
import { listarOrdenesPorCobrar, mensajeDeError, type OrdenPorCobrar } from './cobroApi'

const ESTADO: Record<string, string> = {
  pending: 'Pendiente',
  in_process: 'En proceso',
  completed: 'Completada',
  cancelled: 'Cancelada',
}

function estadoDePago(orden: OrdenPorCobrar): string {
  if (orden.estado === 'cancelled') return 'Cancelada'
  if (orden.pagado <= 0) return 'Sin pago'
  if (orden.pagado < orden.total) return `Saldo ${formatoDinero(orden.total - orden.pagado)}`
  return 'Pagada'
}

// Entrada "Cobro de la orden" del menú: sin ?orden= en la URL se elige la orden de la sucursal activa.
export function ListaOrdenesCobro() {
  const sesion = useSesionActiva()
  const [busqueda, setBusqueda] = useState('')
  const [ordenes, setOrdenes] = useState<OrdenPorCobrar[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    const espera = setTimeout(() => {
      listarOrdenesPorCobrar(busqueda)
        .then((lista) => {
          if (!vigente) return
          setOrdenes(lista)
          setError('')
        })
        .catch((e: unknown) => {
          if (vigente) setError(mensajeDeError(e))
        })
    }, 250)
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [busqueda])

  return (
    <main className="sl-pagina cb-pagina">
      <div className="sl-migas">Recepción / Cobro de la orden</div>
      <h1>Cobro de la orden</h1>
      <p className="sl-subtitulo">Elige la orden de {sesion.sucursal} que quieres cobrar.</p>

      <section className="cb-tarjeta">
        <label className="cb-campo">
          <span>Buscar orden</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Folio o nombre del paciente"
            aria-label="Buscar orden por folio o paciente"
          />
        </label>
      </section>

      {error !== '' && <MensajeError mensaje={error} />}
      {ordenes === null && error === '' && <Cargando mensaje="Cargando órdenes…" />}

      {ordenes !== null && (
        <section className="cb-tarjeta" style={{ marginTop: 20 }}>
          {ordenes.length === 0 ? (
            <p>
              {busqueda.trim() === ''
                ? 'Aún no hay órdenes en esta sucursal.'
                : 'Ninguna orden coincide con la búsqueda.'}{' '}
              <Link to="/recepcion/nueva-orden">Capturar una nueva orden</Link>
            </p>
          ) : (
            <table className="cb-tabla" aria-label="Órdenes de la sucursal">
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Paciente</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th className="cb-derecha">Total</th>
                  <th>Pago</th>
                  <th className="cb-derecha">Acción</th>
                </tr>
              </thead>
              <tbody>
                {ordenes.map((orden) => (
                  <tr key={orden.id}>
                    <td className="cb-mono">{orden.folio}</td>
                    <td>{orden.paciente}</td>
                    <td>{orden.fecha}</td>
                    <td>{ESTADO[orden.estado] ?? orden.estado}</td>
                    <td className="cb-derecha">{formatoDinero(orden.total)}</td>
                    <td>{estadoDePago(orden)}</td>
                    <td className="cb-derecha">
                      <Link to={`/ordenes/cobro?orden=${orden.id}`} aria-label={`Abrir cobro de ${orden.folio}`}>
                        Abrir cobro
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </main>
  )
}
