import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../services/api'
import { IndicadorDePasos, type PasoAsistente } from '../compartido/IndicadorDePasos'
import {
  cambiarTipo,
  describirPoblacion,
  PASO_CONFIRMACION,
  PASO_PARAMETRO,
  PASO_POBLACION,
  PASO_VALORES,
  PASO_VIGENCIA,
  problemaDePoblacion,
  problemaDePoblacionDeRango,
  problemaDeValores,
  problemaDeValoresDeRango,
  problemaDeVigencia,
  rangosParaEnviar,
  rangoVacio,
  sugerirReferencia,
  TEXTO_TIPO,
  type Rango,
  type SexoRango,
  type TipoRango,
  type UnidadEdad,
} from '../features/referencias/asistenteReferencias'
import './referencias.css'

type Version = { id: number; parameterId: number; effectiveFrom: string; rules: Rango[]; userName: string }
type Data = {
  studies: { id: number; name: string; parameters: { id: number; name: string }[] }[]
  versions: Version[]
  audits: { id: number; userName: string; createdAt: string; before: unknown; after: unknown }[]
}

const PASOS: PasoAsistente[] = [
  { titulo: 'Parámetro', descripcion: 'Estudio y parámetro' },
  { titulo: 'Población', descripcion: 'Sexo, edad y condición' },
  { titulo: 'Valores', descripcion: 'Límites y método' },
  { titulo: 'Vigencia', descripcion: 'Desde cuándo aplica' },
  { titulo: 'Confirmación', descripcion: 'Revisa y guarda' },
]

const DESCRIPCION_PASO = [
  'Elige el parámetro al que le registrarás una nueva versión de rangos.',
  'A quién aplica cada rango. Juntos deben cubrir todas las edades, desde 0 hasta sin límite.',
  'Qué se considera normal en cada rango y cómo se imprime en el informe.',
  'La nueva versión aplica a los resultados procesados desde esta fecha. Las anteriores se conservan.',
  'Revisa la versión antes de guardarla. Queda registrada en la bitácora.',
]

function mensajeDeError(e: unknown): string {
  const d = (e as { response?: { data?: { message?: string; error?: { mensaje?: string } } } }).response?.data
  return d?.message ?? d?.error?.mensaje ?? 'No se pudo completar la operación'
}

function fechaHora(fecha: string): string {
  return new Date(fecha).toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function numero(valor: string): number | null {
  return valor === '' ? null : Number(valor)
}

function Campo({ etiqueta, id, ayuda, children }: { etiqueta: string; id: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="rf-campo">
      <label htmlFor={id}>{etiqueta}</label>
      {children}
      {ayuda !== undefined && <small>{ayuda}</small>}
    </div>
  )
}

function Dato({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <div>
      <dt>{termino}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function textoReferencia(rango: Rango): string {
  if (rango.type === 'qualitative') return `${rango.display} (esperado: ${rango.expected ?? ''})`
  return rango.display
}

function textoCriticos(rango: Rango): string {
  if (rango.type !== 'numeric') return '—'
  const partes: string[] = []
  if (rango.criticalLow !== null) partes.push(`< ${rango.criticalLow}`)
  if (rango.criticalHigh !== null) partes.push(`> ${rango.criticalHigh}`)
  return partes.length === 0 ? 'Sin críticos' : partes.join(' · ')
}

export default function ReferenciasPage() {
  const [data, setData] = useState<Data>({ studies: [], versions: [], audits: [] })
  const [cargando, setCargando] = useState(true)
  const [estudioId, setEstudioId] = useState('')
  const [parametroId, setParametroId] = useState('')
  const [rangos, setRangos] = useState<Rango[]>([rangoVacio()])
  // Copia de los rangos al elegir el parámetro, para avisar antes de descartar cambios.
  const [rangosIniciales, setRangosIniciales] = useState(JSON.stringify([rangoVacio()]))
  const [fecha, setFecha] = useState('')
  const [paso, setPaso] = useState(PASO_PARAMETRO)
  const [intentoAvanzar, setIntentoAvanzar] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [guardada, setGuardada] = useState(false)
  const [creandoParametro, setCreandoParametro] = useState(false)
  const [nombreNuevo, setNombreNuevo] = useState('')

  const tarjetaRef = useRef<HTMLElement>(null)
  const primerRender = useRef(true)

  useEffect(() => {
    api
      .get('/referencias')
      .then((r) => setData(r.data))
      .catch((e) => setError(mensajeDeError(e)))
      .finally(() => setCargando(false))
  }, [])

  // Al cambiar de paso, el foco va al primer control de la tarjeta (no en la carga inicial).
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false
      return
    }
    const tarjeta = tarjetaRef.current
    if (tarjeta === null) return
    const control = tarjeta.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled)') ?? tarjeta.querySelector<HTMLElement>('h2')
    control?.focus()
  }, [paso])

  const estudio = data.studies.find((s) => String(s.id) === estudioId) ?? null
  const parametro = estudio?.parameters.find((p) => String(p.id) === parametroId) ?? null
  const versionVigente = data.versions.find((v) => String(v.parameterId) === parametroId) ?? null
  const versionesDelParametro = data.versions.filter((v) => String(v.parameterId) === parametroId)

  function problemaDelPaso(indice: number): string {
    if (indice === PASO_PARAMETRO) return parametro === null ? 'Elige el estudio y el parámetro.' : ''
    if (indice === PASO_POBLACION) return problemaDePoblacion(rangos)
    if (indice === PASO_VALORES) return problemaDeValores(rangos)
    if (indice === PASO_VIGENCIA) return problemaDeVigencia(fecha, versionVigente?.effectiveFrom ?? null, new Date())
    return ''
  }

  function primerPasoPendiente(hasta: number): number {
    for (let i = 0; i < hasta; i++) {
      if (problemaDelPaso(i) !== '') return i
    }
    return -1
  }

  function pasoAlcanzable(indice: number): boolean {
    return indice <= paso || primerPasoPendiente(indice) === -1
  }

  function irAPaso(indice: number) {
    if (!pasoAlcanzable(indice)) return
    setPaso(indice)
    setIntentoAvanzar(false)
  }

  function avanzar() {
    if (problemaDelPaso(paso) !== '') {
      setIntentoAvanzar(true)
      return
    }
    setPaso(Math.min(paso + 1, PASO_CONFIRMACION))
    setIntentoAvanzar(false)
  }

  function retroceder() {
    setPaso(Math.max(paso - 1, PASO_PARAMETRO))
    setIntentoAvanzar(false)
  }

  function descartaCambios(): boolean {
    if (JSON.stringify(rangos) === rangosIniciales) return true
    return window.confirm('¿Cambiar de parámetro? Se perderán los rangos capturados.')
  }

  function cargarRangos(id: string, versiones: Version[]) {
    const ultima = versiones.find((v) => String(v.parameterId) === id)
    const iniciales = ultima ? ultima.rules.map((r) => ({ ...rangoVacio(), ...r })) : [rangoVacio()]
    setRangos(iniciales)
    setRangosIniciales(JSON.stringify(iniciales))
  }

  function elegirEstudio(id: string) {
    if (!descartaCambios()) return
    setEstudioId(id)
    setParametroId('')
    setCreandoParametro(false)
    cargarRangos('', data.versions)
    setAviso('')
  }

  function elegirParametro(id: string) {
    if (!descartaCambios()) return
    setParametroId(id)
    cargarRangos(id, data.versions)
    setAviso('')
  }

  async function crearParametro() {
    if (estudio === null || nombreNuevo.trim() === '' || guardando) return
    setGuardando(true)
    setError('')
    try {
      const creado = (await api.post('/referencias/parametros/crear', { testId: estudio.id, name: nombreNuevo.trim() })).data as { id: number }
      const nuevos = (await api.get('/referencias')).data as Data
      setData(nuevos)
      setParametroId(String(creado.id))
      cargarRangos(String(creado.id), nuevos.versions)
      setNombreNuevo('')
      setCreandoParametro(false)
      setAviso('Parámetro creado. Configura su primera versión.')
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setGuardando(false)
    }
  }

  async function guardar() {
    if (guardando || guardada) return
    const pendiente = primerPasoPendiente(PASO_CONFIRMACION)
    if (pendiente !== -1) {
      setPaso(pendiente)
      setIntentoAvanzar(true)
      return
    }
    setGuardando(true)
    setError('')
    try {
      const effectiveFrom = fecha ? new Date(fecha).toISOString() : new Date().toISOString()
      await api.post(`/referencias/${parametroId}`, { effectiveFrom, rules: rangosParaEnviar(rangos) })
      setData((await api.get('/referencias')).data)
      setGuardada(true)
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setGuardando(false)
    }
  }

  function reiniciar() {
    setEstudioId('')
    setParametroId('')
    cargarRangos('', [])
    setFecha('')
    setPaso(PASO_PARAMETRO)
    setIntentoAvanzar(false)
    setGuardada(false)
    setError('')
    setAviso('')
  }

  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if ((evento.ctrlKey || evento.metaKey) && evento.key === 'Enter' && !guardada) {
        evento.preventDefault()
        if (paso < PASO_CONFIRMACION) avanzar()
        else void guardar()
      }
    }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  })

  function cambiarRango(indice: number, cambios: Partial<Rango>) {
    setRangos(rangos.map((rango, i) => (i === indice ? { ...rango, ...cambios } : rango)))
  }

  function agregarRango() {
    // El nuevo rango continúa donde termina el último: mismo sexo, unidad, tipo y método.
    const ultimo = rangos[rangos.length - 1]
    setRangos([
      ...rangos,
      {
        ...rangoVacio(),
        gender: ultimo.gender,
        ageUnit: ultimo.ageUnit,
        condition: ultimo.condition,
        type: ultimo.type,
        expected: ultimo.type === 'qualitative' ? '' : null,
        unit: ultimo.unit,
        method: ultimo.method,
        minAge: ultimo.maxAge ?? 0,
      },
    ])
  }

  function quitarRango(indice: number) {
    setRangos(rangos.filter((_, i) => i !== indice))
  }

  function aplicarATodos() {
    const primero = rangos[0]
    setRangos(
      rangos.map((rango, i) => {
        if (i === 0) return rango
        const base = rango.type === primero.type ? rango : cambiarTipo(rango, primero.type)
        return { ...base, unit: primero.unit, method: primero.method }
      }),
    )
  }

  function claseRango(indice: number): string {
    return problemasPorRango[indice] ? 'rf-rango rf-rango-error' : 'rf-rango'
  }

  function errorDeRango(indice: number) {
    const problema = problemasPorRango[indice]
    if (!problema) return null
    return (
      <p className="rf-error" role={indice === primerRangoConProblema ? 'alert' : undefined}>
        {problema}
      </p>
    )
  }

  function renderParametro() {
    return (
      <div className="rf-campos">
        <div className="rf-fila">
          <Campo etiqueta="Estudio" id="rf-estudio">
            <select id="rf-estudio" className={estudioId === '' ? 'rf-vacio' : ''} value={estudioId} onChange={(e) => elegirEstudio(e.target.value)}>
              <option value="">Selecciona un estudio</option>
              {data.studies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Parámetro" id="rf-parametro">
            <select
              id="rf-parametro"
              className={parametroId === '' ? 'rf-vacio' : ''}
              value={parametroId}
              disabled={estudio === null}
              onChange={(e) => elegirParametro(e.target.value)}
            >
              <option value="">{estudio === null ? 'Primero elige el estudio' : 'Selecciona un parámetro'}</option>
              {estudio?.parameters.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Campo>
        </div>

        {estudio !== null && estudio.parameters.length === 0 && !creandoParametro && (
          <p className="rf-secundario">Este estudio aún no tiene parámetros. Crea el primero para configurar sus rangos.</p>
        )}

        {estudio !== null &&
          (creandoParametro ? (
            <div className="rf-nuevo-parametro">
              <Campo etiqueta="Nombre del parámetro nuevo" id="rf-nombre-nuevo">
                <input
                  id="rf-nombre-nuevo"
                  maxLength={150}
                  placeholder="Ej. Glucosa en suero"
                  value={nombreNuevo}
                  onChange={(e) => setNombreNuevo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                      e.preventDefault()
                      void crearParametro()
                    }
                  }}
                />
              </Campo>
              <button type="button" className="rf-boton rf-primario" disabled={guardando || nombreNuevo.trim() === ''} onClick={() => void crearParametro()}>
                Crear parámetro
              </button>
              <button type="button" className="rf-boton" onClick={() => setCreandoParametro(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <div>
              <button type="button" className="rf-enlace" onClick={() => setCreandoParametro(true)}>
                + Crear parámetro nuevo en {estudio.name}
              </button>
            </div>
          ))}

        {parametro !== null && (
          <p className="rf-nota">
            {versionVigente === null
              ? 'Este parámetro aún no tiene rangos: empezarás desde cero.'
              : `Versión vigente desde ${fechaHora(versionVigente.effectiveFrom)} · ${versionVigente.rules.length} ${
                  versionVigente.rules.length === 1 ? 'rango' : 'rangos'
                } · ${versionVigente.userName}. Partirás de ella; al guardar se crea una versión nueva.`}
          </p>
        )}
      </div>
    )
  }

  function renderPoblacion() {
    return (
      <>
        <p className="rf-secundario">
          La edad final no se incluye: un rango de 0 a 18 años aplica hasta los 17. Deja vacía la edad final del último rango (sin límite). La
          condición especial es opcional y debe coincidir con la registrada en el paciente.
        </p>
        {rangos.map((rango, i) => (
          <fieldset key={i} className={claseRango(i)}>
            <legend>Rango {i + 1}</legend>
            <div className="rf-rejilla">
              <Campo etiqueta="Sexo" id={`rf-sexo-${i}`}>
                <select id={`rf-sexo-${i}`} value={rango.gender ?? ''} onChange={(e) => cambiarRango(i, { gender: (e.target.value || null) as SexoRango })}>
                  <option value="">Todos</option>
                  <option value="M">Masculino</option>
                  <option value="F">Femenino</option>
                  <option value="Other">Otro</option>
                </select>
              </Campo>
              <Campo etiqueta="Unidad de edad" id={`rf-unidad-edad-${i}`}>
                <select id={`rf-unidad-edad-${i}`} value={rango.ageUnit} onChange={(e) => cambiarRango(i, { ageUnit: e.target.value as UnidadEdad })}>
                  <option value="days">Días</option>
                  <option value="months">Meses</option>
                  <option value="years">Años</option>
                </select>
              </Campo>
              <Campo etiqueta="Edad inicial" id={`rf-edad-min-${i}`}>
                <input id={`rf-edad-min-${i}`} type="number" min={0} step={1} placeholder="Ej. 0" value={rango.minAge ?? ''} onChange={(e) => cambiarRango(i, { minAge: numero(e.target.value) })} />
              </Campo>
              <Campo etiqueta="Edad final" id={`rf-edad-max-${i}`}>
                <input id={`rf-edad-max-${i}`} type="number" min={0} step={1} placeholder="Sin límite" value={rango.maxAge ?? ''} onChange={(e) => cambiarRango(i, { maxAge: numero(e.target.value) })} />
              </Campo>
              <Campo etiqueta="Condición especial" id={`rf-condicion-${i}`} ayuda="Opcional">
                <input id={`rf-condicion-${i}`} maxLength={100} placeholder="Ej. embarazo" value={rango.condition} onChange={(e) => cambiarRango(i, { condition: e.target.value })} />
              </Campo>
              {/* Las semanas solo aplican a condiciones que se miden en semanas (embarazo): se muestran al escribir una condición. */}
              {(rango.condition.trim() !== '' || rango.minWeeks !== null || rango.maxWeeks !== null) && (
                <>
                  <Campo etiqueta="Semana inicial" id={`rf-semana-min-${i}`} ayuda="Opcional, solo si se mide en semanas">
                    <input id={`rf-semana-min-${i}`} type="number" min={0} step={1} placeholder="Ej. 0" value={rango.minWeeks ?? ''} onChange={(e) => cambiarRango(i, { minWeeks: numero(e.target.value) })} />
                  </Campo>
                  <Campo etiqueta="Semana final" id={`rf-semana-max-${i}`} ayuda="No se incluye: 0 a 14 llega a la 13">
                    <input id={`rf-semana-max-${i}`} type="number" min={0} step={1} placeholder="Ej. 14" value={rango.maxWeeks ?? ''} onChange={(e) => cambiarRango(i, { maxWeeks: numero(e.target.value) })} />
                  </Campo>
                </>
              )}
            </div>
            {errorDeRango(i)}
            <div className="rf-pie-rango">
              <span className="rf-secundario">{describirPoblacion(rango)}</span>
              <button type="button" className="rf-boton" disabled={rangos.length === 1} onClick={() => quitarRango(i)} aria-label={`Quitar rango ${i + 1}`}>
                Quitar
              </button>
            </div>
          </fieldset>
        ))}
        <div>
          <button type="button" className="rf-boton" onClick={agregarRango}>
            Agregar rango
          </button>
        </div>
      </>
    )
  }

  function renderValores() {
    return (
      <>
        {rangos.length > 1 && (
          <div>
            <button type="button" className="rf-enlace" onClick={aplicarATodos}>
              Usar el tipo, la unidad y el método del rango 1 en todos
            </button>
          </div>
        )}
        {rangos.map((rango, i) => {
          const sugerida = sugerirReferencia(rango)
          return (
            <fieldset key={i} className={claseRango(i)}>
              <legend>
                Rango {i + 1} · {describirPoblacion(rango)}
              </legend>
              <div className="rf-rejilla">
                <Campo etiqueta="Tipo de resultado" id={`rf-tipo-${i}`}>
                  <select id={`rf-tipo-${i}`} value={rango.type} onChange={(e) => setRangos(rangos.map((r, n) => (n === i ? cambiarTipo(r, e.target.value as TipoRango) : r)))}>
                    <option value="numeric">Numérico</option>
                    <option value="qualitative">Cualitativo</option>
                    <option value="text">Texto abierto</option>
                  </select>
                </Campo>
                {rango.type === 'numeric' && (
                  <>
                    <Campo etiqueta="Unidad de medida" id={`rf-unidad-${i}`}>
                      <input id={`rf-unidad-${i}`} maxLength={100} placeholder="Ej. mg/dL" value={rango.unit} onChange={(e) => cambiarRango(i, { unit: e.target.value })} />
                    </Campo>
                    <Campo etiqueta="Mínimo" id={`rf-minimo-${i}`}>
                      <input id={`rf-minimo-${i}`} type="number" step="0.0001" placeholder="Ej. 70" value={rango.low ?? ''} onChange={(e) => cambiarRango(i, { low: numero(e.target.value) })} />
                    </Campo>
                    <Campo etiqueta="Máximo" id={`rf-maximo-${i}`}>
                      <input id={`rf-maximo-${i}`} type="number" step="0.0001" placeholder="Ej. 99" value={rango.high ?? ''} onChange={(e) => cambiarRango(i, { high: numero(e.target.value) })} />
                    </Campo>
                    <Campo etiqueta="Crítico bajo" id={`rf-critico-bajo-${i}`} ayuda="Opcional">
                      <input id={`rf-critico-bajo-${i}`} type="number" step="0.0001" placeholder="Ej. 40" value={rango.criticalLow ?? ''} onChange={(e) => cambiarRango(i, { criticalLow: numero(e.target.value) })} />
                    </Campo>
                    <Campo etiqueta="Crítico alto" id={`rf-critico-alto-${i}`} ayuda="Opcional">
                      <input id={`rf-critico-alto-${i}`} type="number" step="0.0001" placeholder="Ej. 400" value={rango.criticalHigh ?? ''} onChange={(e) => cambiarRango(i, { criticalHigh: numero(e.target.value) })} />
                    </Campo>
                  </>
                )}
                {rango.type === 'qualitative' && (
                  <Campo etiqueta="Resultado esperado" id={`rf-esperado-${i}`}>
                    <input id={`rf-esperado-${i}`} maxLength={100} placeholder="Ej. Negativo" value={rango.expected ?? ''} onChange={(e) => cambiarRango(i, { expected: e.target.value })} />
                  </Campo>
                )}
                <Campo etiqueta="Referencia visible" id={`rf-referencia-${i}`} ayuda="Así se imprime en el informe.">
                  <input
                    id={`rf-referencia-${i}`}
                    maxLength={100}
                    placeholder={sugerida !== '' ? `Ej. ${sugerida}` : rango.type === 'qualitative' ? 'Ej. Negativo' : 'Ej. Ver interpretación'}
                    value={rango.display}
                    onChange={(e) => cambiarRango(i, { display: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Reactivo / método" id={`rf-metodo-${i}`}>
                  <input id={`rf-metodo-${i}`} maxLength={100} placeholder="Ej. Glucosa oxidasa" value={rango.method} onChange={(e) => cambiarRango(i, { method: e.target.value })} />
                </Campo>
              </div>
              {errorDeRango(i)}
              {sugerida !== '' && rango.display.trim() !== sugerida && (
                <div>
                  <button type="button" className="rf-enlace" onClick={() => cambiarRango(i, { display: sugerida })}>
                    Usar «{sugerida}» como referencia visible
                  </button>
                </div>
              )}
            </fieldset>
          )
        })}
      </>
    )
  }

  function renderVigencia() {
    return (
      <div className="rf-campos">
        <div className="rf-fila">
          <Campo etiqueta="Vigente desde" id="rf-vigencia" ayuda="Hora local. Déjalo vacío para que empiece ahora.">
            <input id="rf-vigencia" type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
        </div>
        {versionVigente !== null && <p className="rf-nota">La versión actual está vigente desde {fechaHora(versionVigente.effectiveFrom)}.</p>}
      </div>
    )
  }

  function botonEditar(destino: number, nombre: string) {
    return (
      <button type="button" className="rf-enlace" aria-label={`Editar ${nombre}`} onClick={() => irAPaso(destino)}>
        Editar
      </button>
    )
  }

  function renderConfirmacion() {
    return (
      <div className="rf-confirmacion">
        <section aria-labelledby="rf-conf-parametro">
          <header>
            <h3 id="rf-conf-parametro">Parámetro y vigencia</h3>
            {botonEditar(PASO_PARAMETRO, 'parámetro')}
          </header>
          <dl>
            <Dato termino="Estudio">{estudio?.name}</Dato>
            <Dato termino="Parámetro">{parametro?.name}</Dato>
            <Dato termino="Vigente desde">{fecha === '' ? 'Al guardar' : fechaHora(fecha)}</Dato>
          </dl>
        </section>
        <section aria-labelledby="rf-conf-rangos">
          <header>
            <h3 id="rf-conf-rangos">
              {rangos.length} {rangos.length === 1 ? 'rango' : 'rangos'}
            </h3>
            <span className="rf-editar-varios">
              {botonEditar(PASO_POBLACION, 'población')}
              {botonEditar(PASO_VALORES, 'valores')}
            </span>
          </header>
          <div className="rf-desplazable">
            <table className="rf-tabla">
              <thead>
                <tr>
                  <th>Aplica a</th>
                  <th>Tipo</th>
                  <th>Referencia</th>
                  <th>Críticos</th>
                  <th>Método</th>
                </tr>
              </thead>
              <tbody>
                {rangos.map((rango, i) => (
                  <tr key={i}>
                    <td>{describirPoblacion(rango)}</td>
                    <td>{TEXTO_TIPO[rango.type]}</td>
                    <td>{textoReferencia(rango)}</td>
                    <td>{textoCriticos(rango)}</td>
                    <td>{rango.method}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    )
  }

  function renderPaso() {
    if (paso === PASO_PARAMETRO) return renderParametro()
    if (paso === PASO_POBLACION) return renderPoblacion()
    if (paso === PASO_VALORES) return renderValores()
    if (paso === PASO_VIGENCIA) return renderVigencia()
    return renderConfirmacion()
  }

  // Si el problema es de un rango en particular, el aviso va dentro de ese rango (marcado en rojo);
  // los problemas entre rangos (huecos de edad, sexo mezclado) van al final de la tarjeta.
  let problemasPorRango: string[] = []
  if (intentoAvanzar && paso === PASO_POBLACION) problemasPorRango = rangos.map(problemaDePoblacionDeRango)
  if (intentoAvanzar && paso === PASO_VALORES) problemasPorRango = rangos.map(problemaDeValoresDeRango)
  const primerRangoConProblema = problemasPorRango.findIndex((problema) => problema !== '')
  const mensajePaso = intentoAvanzar && primerRangoConProblema === -1 ? problemaDelPaso(paso) : ''

  return (
    <main className="sl-pagina rf-pagina">
      <div className="sl-migas">Resultados / Rangos de referencia</div>
      <h1>Rangos de referencia</h1>
      <p className="sl-subtitulo">Solo administradores y químicos pueden registrar versiones. Las versiones anteriores se conservan.</p>

      {cargando ? (
        <p role="status">Cargando parámetros…</p>
      ) : (
        <>
          <IndicadorDePasos
            pasos={PASOS}
            actual={guardada ? PASO_CONFIRMACION : paso}
            terminado={guardada}
            textoTerminado="Versión guardada"
            etiqueta="Pasos para registrar una versión de rangos"
            alcanzable={pasoAlcanzable}
            onIr={irAPaso}
          />

          {error !== '' && (
            <p className="rf-error" role="alert">
              {error}
            </p>
          )}
          {aviso !== '' && (
            <p className="rf-aviso" role="status">
              {aviso}
            </p>
          )}

          {guardada ? (
            <section className="rf-tarjeta rf-exito" aria-labelledby="rf-titulo-guardada">
              <h2 id="rf-titulo-guardada">Versión guardada en bitácora.</h2>
              <p>
                {estudio?.name} · {parametro?.name}: {rangos.length} {rangos.length === 1 ? 'rango' : 'rangos'}, vigente desde{' '}
                {fecha === '' ? 'ahora' : fechaHora(fecha)}.
              </p>
              <div className="rf-botones">
                <button type="button" className="rf-boton rf-primario" onClick={reiniciar}>
                  Configurar otro parámetro
                </button>
              </div>
            </section>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                if (paso < PASO_CONFIRMACION) avanzar()
                else void guardar()
              }}
            >
              <section className="rf-tarjeta" key={paso} ref={tarjetaRef} aria-labelledby="rf-titulo-paso">
                <div className="rf-encabezado">
                  <h2 id="rf-titulo-paso" tabIndex={-1}>
                    {PASOS[paso].titulo}
                  </h2>
                  <p className="rf-secundario">{DESCRIPCION_PASO[paso]}</p>
                </div>
                {renderPaso()}
                {mensajePaso !== '' && (
                  <p className="rf-error" role="alert">
                    {mensajePaso}
                  </p>
                )}
              </section>

              <div className="rf-pie">
                <button type="button" className="rf-boton" onClick={retroceder} disabled={paso === PASO_PARAMETRO}>
                  Anterior
                </button>
                <div className="rf-botones">
                  <kbd>Ctrl + Enter</kbd>
                  <button type="submit" className="rf-boton rf-primario" disabled={guardando}>
                    {paso < PASO_CONFIRMACION ? 'Siguiente' : guardando ? 'Guardando…' : 'Guardar nueva versión'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </>
      )}

      {parametro !== null && versionesDelParametro.length > 0 && (
        <section className="rf-historial">
          <h2>Versiones de {parametro.name}</h2>
          {versionesDelParametro.map((v) => (
            <details key={v.id}>
              <summary>
                Desde {fechaHora(v.effectiveFrom)} · {v.userName} · {v.rules.length} {v.rules.length === 1 ? 'rango' : 'rangos'}
              </summary>
              <ul>
                {v.rules.map((r, i) => (
                  <li key={i}>
                    {describirPoblacion({ ...rangoVacio(), ...r })}: {textoReferencia(r)}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}

      <section className="rf-historial">
        <h2>Bitácora</h2>
        {data.audits.length === 0 && <p className="rf-secundario">Sin cambios registrados.</p>}
        {data.audits.map((a) => (
          <details key={a.id}>
            <summary>
              {fechaHora(a.createdAt)} · {a.userName}
            </summary>
            <h3>Anterior</h3>
            <pre>{JSON.stringify(a.before, null, 2)}</pre>
            <h3>Nuevo</h3>
            <pre>{JSON.stringify(a.after, null, 2)}</pre>
          </details>
        ))}
      </section>
    </main>
  )
}
