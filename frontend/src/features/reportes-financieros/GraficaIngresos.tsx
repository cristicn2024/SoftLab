import { dineroCorto, dineroExacto } from './rangos'

type Punto = { clave: string; etiqueta: string; ingresos: number }

// Con muchas barras (vista diaria) se ocultan montos y etiquetas intermedias para que no se encimen.
const MAXIMO_CON_MONTOS = 16
const MAXIMO_DE_ETIQUETAS = 16

export function GraficaIngresos({ titulo, puntos }: { titulo: string; puntos: Punto[] }) {
  const maximo = Math.max(1, ...puntos.map((punto) => punto.ingresos))
  const conMontos = puntos.length <= MAXIMO_CON_MONTOS
  const saltoDeEtiqueta = Math.max(1, Math.ceil(puntos.length / MAXIMO_DE_ETIQUETAS))
  const resumen = puntos.map((punto) => `${punto.etiqueta}: ${dineroExacto(punto.ingresos)}`).join('; ')

  return (
    <section className="vt-tarjeta vt-grafica">
      <h2>{titulo}</h2>
      <div className="vt-barras" role="img" aria-label={`${titulo}. ${resumen}`}>
        {puntos.map((punto, indice) => {
          const alto = (punto.ingresos / maximo) * 100
          const mostrarEtiqueta = indice % saltoDeEtiqueta === 0
          return (
            <div key={punto.clave} className="vt-columna" title={`${punto.etiqueta}: ${dineroExacto(punto.ingresos)}`}>
              <div className="vt-area">
                {conMontos && <span className="vt-monto">{dineroCorto(punto.ingresos)}</span>}
                <div className="vt-barra" style={{ height: `${alto}%` }} />
              </div>
              <span className="vt-eje">{mostrarEtiqueta ? punto.etiqueta : ''}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
