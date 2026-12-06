import type { CSSProperties } from 'react'
import './indicadorDePasos.css'

export interface PasoAsistente {
  titulo: string
  descripcion?: string
}

interface Props {
  pasos: PasoAsistente[]
  actual: number
  // Con terminado, todos los pasos se muestran completos y ya no se puede navegar entre ellos.
  terminado?: boolean
  // Texto del contador cuando el asistente ya terminó.
  textoTerminado?: string
  etiqueta: string
  alcanzable: (indice: number) => boolean
  onIr: (indice: number) => void
}

type EstadoPaso = 'completo' | 'actual' | 'pendiente'

const TEXTO_ESTADO: Record<EstadoPaso, string> = {
  completo: 'completado',
  actual: 'paso actual',
  pendiente: 'pendiente',
}

// Indicador de progreso de un asistente paso a paso: círculos numerados unidos por una línea
// que se rellena conforme se avanza. Los pasos alcanzables se pueden pulsar para regresar o adelantar.
export function IndicadorDePasos({ pasos, actual, terminado = false, textoTerminado = 'Orden completada', etiqueta, alcanzable, onIr }: Props) {
  let contador = `Paso ${actual + 1} de ${pasos.length} · ${pasos[actual]?.titulo ?? ''}`
  if (terminado) contador = textoTerminado

  return (
    <nav className="ip-indicador no-print" aria-label={etiqueta}>
      <p className="ip-contador" aria-live="polite">{contador}</p>
      <ol className="ip-pasos" style={{ '--ip-total': pasos.length } as CSSProperties}>
        {pasos.map((paso, indice) => {
          let estado: EstadoPaso = 'pendiente'
          if (terminado || indice < actual) estado = 'completo'
          else if (indice === actual) estado = 'actual'
          const bloqueado = terminado || indice === actual || !alcanzable(indice)
          return (
            <li key={paso.titulo} className={`ip-paso ip-${estado}`}>
              <button
                type="button"
                onClick={() => onIr(indice)}
                disabled={bloqueado}
                aria-current={indice === actual && !terminado ? 'step' : undefined}
                aria-label={`Paso ${indice + 1}: ${paso.titulo} (${TEXTO_ESTADO[estado]})`}
              >
                <span className="ip-circulo" aria-hidden="true">{estado === 'completo' ? '✓' : indice + 1}</span>
                <span className="ip-texto" aria-hidden="true">
                  <b>{paso.titulo}</b>
                  {paso.descripcion && <small>{paso.descripcion}</small>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
