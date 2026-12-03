import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'
import { mensajeDeError } from '../../compartido/api'
import { ResultFlag } from '../../components/ResultFlag'
import type { Flag } from '../results/interpretation'
import { banderaEnVivo, esBanderaCritica, NOTIFICACION_INICIAL, prepararValor } from './captura'
import { modificarResultado } from './servicio'
import type { DestinatarioCritico, MedioDeContacto, NotificacionCritica, ResultadoGuardado } from './tipos'

type Edicion = {
  resultId: number
  valor: string
  motivo: string
  notificacion: NotificacionCritica
}

function horaDeCaptura(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
}

/**
 * HU 7.4 CA3 · Resultados ya guardados de la orden. Al corregir uno, el backend registra en la
 * bitácora inviolable quién lo cambió, cuándo, desde qué sucursal, el valor original y el nuevo.
 */
export function ResultadosGuardados({
  idOrden,
  resultados,
  onModificado,
}: {
  idOrden: number
  resultados: ResultadoGuardado[]
  onModificado: (texto: string) => Promise<void> | void
}) {
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  function editar(resultado: ResultadoGuardado) {
    setEdicion({ resultId: resultado.resultId, valor: resultado.value, motivo: '', notificacion: NOTIFICACION_INICIAL })
    setError('')
  }

  function cambiar(cambios: Partial<Edicion>) {
    if (edicion === null) return
    setEdicion({ ...edicion, ...cambios })
    setError('')
  }

  async function guardar(resultado: ResultadoGuardado) {
    if (edicion === null || guardando) return
    const preparado = prepararValor(edicion.valor, resultado.rule)
    if (!preparado.ok) {
      setError(preparado.mensaje)
      return
    }
    if (preparado.valor === resultado.value) {
      setError('El valor es igual al guardado.')
      return
    }
    const bandera = banderaEnVivo(edicion.valor, resultado.rule)
    if (esBanderaCritica(bandera) && edicion.notificacion.recipientName.trim() === '') {
      setError('Es un valor crítico: escribe a quién se notificó.')
      return
    }

    setGuardando(true)
    try {
      const motivo = edicion.motivo.trim()
      await modificarResultado(idOrden, resultado.resultId, {
        value: edicion.valor,
        ...(motivo !== '' ? { reason: motivo } : {}),
        ...(esBanderaCritica(bandera) ? { notification: edicion.notificacion } : {}),
      })
      setEdicion(null)
      await onModificado(`${resultado.parameterName} modificado. El cambio quedó registrado en la bitácora.`)
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setGuardando(false)
    }
  }

  const filas: ReactNode[] = []
  for (const resultado of resultados) {
    const editando = edicion !== null && edicion.resultId === resultado.resultId
    let bandera: Flag | null = (resultado.flag as Flag | null) ?? null
    if (editando) bandera = banderaEnVivo(edicion.valor, resultado.rule)

    filas.push(
      <Fragment key={resultado.resultId}>
        <tr>
          <td>
            {resultado.parameterName}
            <small className="muted rg-estudio">{resultado.testName}</small>
          </td>
          <td className="mono">{resultado.value}</td>
          <td>{resultado.unit ?? '—'}</td>
          <td>{resultado.rangeText ?? 'Sin rango'}</td>
          <td>{bandera !== null && <ResultFlag value={bandera} />}</td>
          <td className="muted">{horaDeCaptura(resultado.capturedAt)}</td>
          <td>
            {!editando && (
              <button type="button" className="outline" disabled={edicion !== null} onClick={() => editar(resultado)}>
                Modificar
              </button>
            )}
          </td>
        </tr>
        {editando && (
          <tr className="rg-edicion">
            <td colSpan={7}>
              <fieldset className="rg-fieldset" disabled={guardando}>
                <div className="rg-campos">
                  <label>
                    Nuevo valor
                    <input
                      aria-label={`Nuevo valor de ${resultado.parameterName}`}
                      autoFocus
                      autoComplete="off"
                      inputMode="decimal"
                      value={edicion.valor}
                      onChange={(e) => cambiar({ valor: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void guardar(resultado)
                        if (e.key === 'Escape') setEdicion(null)
                      }}
                    />
                  </label>
                  <label className="rg-motivo">
                    Motivo (opcional)
                    <input
                      aria-label="Motivo del cambio"
                      maxLength={255}
                      autoComplete="off"
                      value={edicion.motivo}
                      onChange={(e) => cambiar({ motivo: e.target.value })}
                    />
                  </label>
                  {esBanderaCritica(bandera) && (
                    <>
                      <label>
                        Notificado a
                        <select
                          aria-label="Notificado a"
                          value={edicion.notificacion.recipient}
                          onChange={(e) => cambiar({ notificacion: { ...edicion.notificacion, recipient: e.target.value as DestinatarioCritico } })}
                        >
                          <option value="doctor">Médico</option>
                          <option value="patient">Paciente</option>
                        </select>
                      </label>
                      <label>
                        Nombre
                        <input
                          aria-label="Nombre de quien se notificó"
                          maxLength={150}
                          value={edicion.notificacion.recipientName}
                          onChange={(e) => cambiar({ notificacion: { ...edicion.notificacion, recipientName: e.target.value } })}
                        />
                      </label>
                      <label>
                        Medio
                        <select
                          aria-label="Medio de contacto"
                          value={edicion.notificacion.contactMethod}
                          onChange={(e) => cambiar({ notificacion: { ...edicion.notificacion, contactMethod: e.target.value as MedioDeContacto } })}
                        >
                          <option value="phone">Teléfono</option>
                          <option value="email">Correo</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="in_person">En persona</option>
                        </select>
                      </label>
                    </>
                  )}
                  <div className="rg-acciones">
                    <button type="button" className="primary" onClick={() => void guardar(resultado)}>
                      Guardar cambio
                    </button>
                    <button type="button" className="outline" onClick={() => setEdicion(null)}>
                      Cancelar
                    </button>
                  </div>
                </div>
                {error !== '' && (
                  <p className="rg-error" role="alert">
                    {error}
                  </p>
                )}
              </fieldset>
            </td>
          </tr>
        )}
      </Fragment>,
    )
  }

  return (
    <section className="rg-seccion" aria-label="Resultados guardados">
      <h2>Resultados guardados</h2>
      <p>Si corriges un resultado, se registra quién lo cambió, cuándo, desde qué sucursal, el valor anterior y el nuevo.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>PARÁMETRO</th>
              <th>RESULTADO</th>
              <th>UNIDAD</th>
              <th>RANGO</th>
              <th>BANDERA</th>
              <th>CAPTURADO</th>
              <th></th>
            </tr>
          </thead>
          <tbody>{filas}</tbody>
        </table>
      </div>
    </section>
  )
}
