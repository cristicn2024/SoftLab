import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { IndicadorDePasos, type PasoAsistente } from '../../compartido/IndicadorDePasos'
import {
  agregarIndicacion,
  AREAS,
  CONTENEDORES,
  estudioAFormulario,
  formularioACuerpo,
  formularioVacio,
  leerPrecio,
  MUESTRAS,
  opcionesCon,
  PASO_CONFIRMACION,
  PASO_DATOS,
  PASO_EXTERNO,
  PASO_INDICACIONES,
  PASO_MUESTRA,
  problemaDePaso,
  quitarIndicacion,
  TIPOS_DE_INDICACION,
} from './formularioEstudio'
import { crearEstudio, guardarEstudio, obtenerEstudio, obtenerLaboratorios } from './servicio'
import type { EstudioCatalogo, FormularioEstudio, LaboratorioExterno, TipoIndicacion } from './tipos'
import './catalogo-estudios.css'

const RUTA_ESTUDIOS = '/catalogo/estudios'

const PASOS: PasoAsistente[] = [
  { titulo: 'Datos', descripcion: 'Clave, nombre y área' },
  { titulo: 'Muestra', descripcion: 'Tipo, contenedor y a quién aplica' },
  { titulo: 'Indicaciones', descripcion: 'Preparación del paciente' },
  { titulo: 'Laboratorio externo', descripcion: 'Si se maquila fuera' },
  { titulo: 'Confirmación', descripcion: 'Revisa y guarda' },
]

const TITULO_PASO = ['Datos del estudio', 'Muestra', 'Indicaciones', 'Laboratorio externo', 'Confirmación']

const TEXTO_SEXO: Record<string, string> = { BOTH: 'Ambos', F: 'Solo femenino', M: 'Solo masculino' }

function Campo({ etiqueta, id, ayuda, children }: { etiqueta: string; id: string; ayuda?: string; children: ReactNode }) {
  let clase = 'ce-campo'
  if (ayuda !== undefined) clase = 'ce-campo con-ayuda'
  return (
    <div className={clase}>
      <label className="ce-etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="ce-foco">{children}</div>
      {ayuda !== undefined && <p className="ce-ayuda">{ayuda}</p>}
    </div>
  )
}

function Opciones({ lista }: { lista: string[] }) {
  const opciones: ReactNode[] = []
  for (const opcion of lista) {
    opciones.push(
      <option key={opcion} value={opcion}>
        {opcion}
      </option>,
    )
  }
  return <>{opciones}</>
}

// Mientras el selector está en su opción vacía ("Selecciona…"), el texto se ve tenue como un texto guía.
function claseSelector(valor: string): string {
  if (valor === '') return 'ce-control ce-vacio'
  return 'ce-control'
}

function CajaDeError({ mensaje }: { mensaje: string }) {
  return (
    <div className="ce-error" role="alert">
      <b>ERROR</b>
      <strong>{mensaje}</strong>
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

// Una ruta sirve para crear (/catalogo/estudios/nuevo) y otra para editar; la key reinicia el
// asistente al pasar de una a otra, por ejemplo de "estudio creado" a "editar este estudio".
export default function PaginaEstudio() {
  const { idEstudio } = useParams()
  return <AsistenteEstudio key={idEstudio ?? 'nuevo'} idEstudio={idEstudio} />
}

function AsistenteEstudio({ idEstudio }: { idEstudio: string | undefined }) {
  const navegar = useNavigate()
  const creando = idEstudio === undefined
  const id = Number(idEstudio)

  const [cargando, setCargando] = useState(true)
  const [estudio, setEstudio] = useState<EstudioCatalogo | null>(null)
  const [formulario, setFormulario] = useState<FormularioEstudio | null>(null)
  // Copia del formulario al cargar o guardar, para saber si hay cambios sin guardar.
  const [inicial, setInicial] = useState('')
  const [precio, setPrecio] = useState('')
  const [laboratorios, setLaboratorios] = useState<LaboratorioExterno[]>([])
  const [error, setError] = useState('')
  const [guardado, setGuardado] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [creado, setCreado] = useState<EstudioCatalogo | null>(null)
  const [agregando, setAgregando] = useState(false)
  const [tipoNuevo, setTipoNuevo] = useState<TipoIndicacion>('preparacion')
  const [textoNuevo, setTextoNuevo] = useState('')
  const [errorIndicacion, setErrorIndicacion] = useState('')
  const [paso, setPaso] = useState(PASO_DATOS)
  const [intentoAvanzar, setIntentoAvanzar] = useState(false)

  const tarjetaRef = useRef<HTMLElement>(null)
  const primerRender = useRef(true)

  useEffect(() => {
    let activo = true
    let pedirEstudio: Promise<EstudioCatalogo | null> = Promise.resolve(null)
    if (!creando) pedirEstudio = obtenerEstudio(id)
    Promise.all([pedirEstudio, obtenerLaboratorios()])
      .then(function cargar([encontrado, labs]) {
        if (!activo) return
        if (creando) {
          const vacio = formularioVacio()
          setFormulario(vacio)
          setInicial(JSON.stringify(vacio))
        } else if (encontrado === null) {
          setError('No existe el estudio en este laboratorio.')
        } else {
          const cargado = estudioAFormulario(encontrado)
          setEstudio(encontrado)
          setFormulario(cargado)
          setInicial(JSON.stringify(cargado))
        }
        setLaboratorios(labs)
        setCargando(false)
      })
      .catch(function fallo(e: unknown) {
        if (!activo) return
        setError(mensajeDeError(e))
        setCargando(false)
      })
    return () => {
      activo = false
    }
  }, [creando, id])

  // Al cambiar de paso, el foco va al primer control de la tarjeta (no en la carga inicial).
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false
      return
    }
    const tarjeta = tarjetaRef.current
    if (tarjeta === null) return
    const control = tarjeta.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), [role="switch"]') ?? tarjeta.querySelector<HTMLElement>('h2')
    control?.focus()
  }, [paso])

  const precioDelPaso = creando ? precio : null

  function problemaDelPaso(indice: number): string {
    if (formulario === null) return ''
    return problemaDePaso(formulario, indice, precioDelPaso)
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
    setPaso(Math.max(paso - 1, PASO_DATOS))
    setIntentoAvanzar(false)
  }

  function cambiar(cambios: Partial<FormularioEstudio>) {
    if (formulario === null) return
    setFormulario({ ...formulario, ...cambios })
    setGuardado('')
  }

  function hayCambios(): boolean {
    if (formulario === null || creado !== null) return false
    return JSON.stringify(formulario) !== inicial || precio !== ''
  }

  function cancelar() {
    if (hayCambios() && !window.confirm('¿Salir sin guardar? Se perderán los cambios capturados.')) return
    navegar(RUTA_ESTUDIOS)
  }

  async function guardar() {
    if (formulario === null || guardando || creado !== null) return
    setError('')
    setGuardado('')
    // Ctrl + S funciona desde cualquier paso: si falta algo, lleva al primer paso pendiente.
    const pendiente = primerPasoPendiente(PASO_CONFIRMACION)
    if (pendiente !== -1) {
      setPaso(pendiente)
      setIntentoAvanzar(true)
      return
    }
    let precioFinal: string | number = estudio?.price ?? ''
    if (creando) {
      const leido = leerPrecio(precio)
      if (!leido.ok) return
      precioFinal = leido.valor
    }
    const cuerpo = formularioACuerpo(formulario, precioFinal)
    if (!cuerpo.ok) {
      setError(cuerpo.mensaje)
      return
    }
    setGuardando(true)
    try {
      if (creando) {
        setCreado(await crearEstudio(cuerpo.valor))
        return
      }
      if (estudio === null) return
      await guardarEstudio(estudio.id, cuerpo.valor)
      const actualizado = await obtenerEstudio(estudio.id)
      if (actualizado !== null) {
        const recargado = estudioAFormulario(actualizado)
        setEstudio(actualizado)
        setFormulario(recargado)
        setInicial(JSON.stringify(recargado))
      }
      setGuardado('Cambios guardados. Quedaron registrados en la bitácora.')
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setGuardando(false)
    }
  }

  function reiniciar() {
    const vacio = formularioVacio()
    setFormulario(vacio)
    setInicial(JSON.stringify(vacio))
    setPrecio('')
    setCreado(null)
    setError('')
    setAgregando(false)
    setTextoNuevo('')
    setErrorIndicacion('')
    setPaso(PASO_DATOS)
    setIntentoAvanzar(false)
  }

  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        cancelar()
        return
      }
      const modificador = evento.ctrlKey || evento.metaKey
      if (modificador && evento.key.toLowerCase() === 's') {
        evento.preventDefault()
        void guardar()
        return
      }
      if (modificador && evento.key === 'Enter') {
        evento.preventDefault()
        if (paso < PASO_CONFIRMACION) avanzar()
        else void guardar()
      }
    }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  })

  function confirmarIndicacion() {
    if (formulario === null) return
    const resultado = agregarIndicacion(formulario.indicaciones, tipoNuevo, textoNuevo)
    if (!resultado.ok) {
      setErrorIndicacion(resultado.mensaje)
      return
    }
    setErrorIndicacion('')
    cambiar({ indicaciones: resultado.valor })
    setAgregando(false)
    setTextoNuevo('')
  }

  let migas = 'Catálogo clínico / Estudios / Nuevo'
  if (estudio !== null) migas = `Catálogo clínico / Estudios / ${estudio.code} / Editar`
  else if (!creando) migas = 'Catálogo clínico / Estudios / Editar'

  if (cargando) {
    return (
      <main className="ce-pagina">
        <Cargando mensaje={creando ? 'Preparando el formulario…' : 'Cargando estudio…'} />
      </main>
    )
  }

  if (formulario === null) {
    return (
      <main className="ce-pagina">
        <p className="ce-migas">{migas}</p>
        <CajaDeError mensaje={error} />
        <Link className="ce-boton fijo" to={RUTA_ESTUDIOS}>
          Volver a estudios
        </Link>
      </main>
    )
  }

  const nombreLaboratorio = laboratorios.find((laboratorio) => String(laboratorio.id) === formulario.externalLabId)?.name ?? ''
  const mensajePaso = intentoAvanzar ? problemaDelPaso(paso) : ''

  function renderDatos(f: FormularioEstudio) {
    return (
      <div className="ce-campos">
        <div className="ce-fila-campos">
          <Campo etiqueta="Clave única *" id="ce-clave">
            <input id="ce-clave" className="ce-control" placeholder="Ej. GLU001" required maxLength={30} value={f.code} onChange={(e) => cambiar({ code: e.target.value })} />
          </Campo>
          {creando && (
            <Campo etiqueta="Precio *" id="ce-precio">
              <input
                id="ce-precio"
                className="ce-control"
                inputMode="decimal"
                placeholder="Ej. $350.00"
                value={precio}
                onChange={(e) => {
                  setPrecio(e.target.value)
                  setGuardado('')
                }}
              />
            </Campo>
          )}
        </div>
        <Campo etiqueta="Nombre del estudio *" id="ce-nombre">
          <input id="ce-nombre" className="ce-control" placeholder="Ej. Glucosa en ayuno" required maxLength={150} value={f.name} onChange={(e) => cambiar({ name: e.target.value })} />
        </Campo>
        <div className="ce-fila-campos">
          <Campo etiqueta="Área / departamento *" id="ce-area">
            <div className="ce-selector">
              <select id="ce-area" className={claseSelector(f.department)} value={f.department} onChange={(e) => cambiar({ department: e.target.value })}>
                <option value="">Selecciona un área</option>
                <Opciones lista={opcionesCon(AREAS, f.department)} />
              </select>
            </div>
          </Campo>
          <Campo etiqueta="Estatus *" id="ce-estatus">
            <div className="ce-selector">
              <select id="ce-estatus" className="ce-control" value={String(f.status)} onChange={(e) => cambiar({ status: e.target.value === 'true' })}>
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </select>
            </div>
          </Campo>
        </div>
      </div>
    )
  }

  function renderMuestra(f: FormularioEstudio) {
    return (
      <>
        <div className="ce-campos">
          <div className="ce-fila-campos">
            <Campo etiqueta="Tipo de muestra *" id="ce-tipo-muestra">
              <div className="ce-selector">
                <select id="ce-tipo-muestra" className={claseSelector(f.sampleType)} value={f.sampleType} onChange={(e) => cambiar({ sampleType: e.target.value })}>
                  <option value="">Selecciona la muestra</option>
                  <Opciones lista={opcionesCon(MUESTRAS, f.sampleType)} />
                </select>
              </div>
            </Campo>
            <Campo etiqueta="Tipo de contenedor" id="ce-contenedor">
              <div className="ce-selector">
                <select id="ce-contenedor" className="ce-control" value={f.containerType} onChange={(e) => cambiar({ containerType: e.target.value })}>
                  <option value="">Sin contenedor</option>
                  <Opciones lista={opcionesCon(CONTENEDORES, f.containerType)} />
                </select>
              </div>
            </Campo>
          </div>
          <div className="ce-fila-campos">
            <Campo etiqueta="Volumen requerido" id="ce-volumen" ayuda="Número y unidad, por ejemplo 3 ml. Déjalo vacío si no aplica.">
              <input id="ce-volumen" className="ce-control" placeholder="Ej. 3 ml" value={f.volumen} onChange={(e) => cambiar({ volumen: e.target.value })} />
            </Campo>
            <Campo etiqueta="Aplica a" id="ce-sexo" ayuda="Opciones: Ambos, Solo femenino, Solo masculino">
              <div className="ce-selector">
                <select id="ce-sexo" className="ce-control" value={f.genderRestriction} onChange={(e) => cambiar({ genderRestriction: e.target.value })}>
                  <option value="BOTH">Ambos</option>
                  <option value="F">Solo femenino</option>
                  <option value="M">Solo masculino</option>
                </select>
              </div>
            </Campo>
          </div>
        </div>
        <p className="ce-secundario">
          Si el estudio no corresponde al sexo del paciente, el sistema advierte al crear la orden (Solo femenino advierte si el paciente es hombre; Solo
          masculino, si es mujer). Un usuario con permiso puede autorizar una excepción y debe registrar el motivo.
        </p>
      </>
    )
  }

  function renderIndicaciones(f: FormularioEstudio) {
    let placeholderNuevo = 'Ej. Acudir antes de las 9:00'
    if (tipoNuevo === 'preparacion') placeholderNuevo = 'Ej. Recolectar la primera orina de la mañana'
    if (tipoNuevo === 'medicamentos') placeholderNuevo = 'Ej. Suspender biotina 48 h antes'
    if (tipoNuevo === 'ayuno') placeholderNuevo = 'Ej. 8 (escribe 0 si no requiere ayuno)'
    return (
      <>
        <div className="ce-indicaciones">
          <p className="ce-etiqueta">Indicaciones de preparación</p>
          {f.indicaciones.length === 0 && <p className="ce-secundario">Sin indicaciones. El paciente no necesita prepararse.</p>}
          {f.indicaciones.map((indicacion, i) => (
            <div className="ce-indicacion" key={`${indicacion.tipo}-${i}`}>
              <span>{indicacion.texto}</span>
              <div className="ce-envoltura-boton">
                <button
                  type="button"
                  className="ce-boton fijo"
                  aria-label={`Quitar ${indicacion.texto}`}
                  onClick={() => cambiar({ indicaciones: quitarIndicacion(f.indicaciones, i) })}
                >
                  Quitar
                </button>
              </div>
            </div>
          ))}
          {agregando && (
            <div className="ce-nueva-indicacion">
              <div className="ce-selector">
                <select className="ce-control" aria-label="Tipo de indicación" value={tipoNuevo} onChange={(e) => setTipoNuevo(e.target.value as TipoIndicacion)}>
                  {TIPOS_DE_INDICACION.map((tipo) => (
                    <option key={tipo.valor} value={tipo.valor}>
                      {tipo.etiqueta}
                    </option>
                  ))}
                </select>
              </div>
              <input
                className="ce-control"
                aria-label="Nueva indicación"
                placeholder={placeholderNuevo}
                value={textoNuevo}
                onChange={(e) => setTextoNuevo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                    e.preventDefault()
                    confirmarIndicacion()
                  }
                }}
              />
              <button type="button" className="ce-boton fijo primario" onClick={confirmarIndicacion}>
                Agregar
              </button>
            </div>
          )}
          {errorIndicacion !== '' && (
            <p className="ce-aviso-paso" role="alert">
              {errorIndicacion}
            </p>
          )}
          <div>
            <div className="ce-envoltura-boton ce-en-linea">
              <button
                type="button"
                className="ce-boton fijo"
                onClick={() => {
                  setAgregando(!agregando)
                  setErrorIndicacion('')
                }}
              >
                {agregando ? 'Cerrar' : 'Agregar indicación'}
              </button>
            </div>
          </div>
        </div>
        <p className="ce-secundario">Las indicaciones se muestran al registrar la orden y se pueden imprimir o enviar al paciente.</p>
      </>
    )
  }

  function renderExterno(f: FormularioEstudio) {
    const externoApagado = !f.esExterno
    return (
      <>
        <div className="ce-opcion-externo">
          <button
            type="button"
            role="switch"
            className="ce-interruptor"
            aria-checked={f.esExterno}
            aria-labelledby="ce-externo-titulo"
            onClick={() => cambiar({ esExterno: !f.esExterno })}
          >
            <span />
          </button>
          <div>
            <strong id="ce-externo-titulo">Se procesa en laboratorio externo</strong>
            <span className="ce-secundario">{f.esExterno ? 'Activo' : 'Inactivo'}</span>
          </div>
        </div>
        <div className="ce-campos">
          <Campo etiqueta="Laboratorio que lo procesa" id="ce-laboratorio">
            <div className="ce-selector">
              <select
                id="ce-laboratorio"
                className={claseSelector(f.externalLabId)}
                disabled={externoApagado}
                value={f.externalLabId}
                onChange={(e) => cambiar({ externalLabId: e.target.value })}
              >
                <option value="">Selecciona un laboratorio</option>
                {laboratorios.map((laboratorio) => (
                  <option key={laboratorio.id} value={String(laboratorio.id)}>
                    {laboratorio.name}
                  </option>
                ))}
              </select>
            </div>
          </Campo>
          <div className="ce-fila-campos">
            <Campo etiqueta="Tiempo estimado de entrega en días" id="ce-dias">
              <input
                id="ce-dias"
                className="ce-control"
                type="number"
                min={1}
                max={365}
                step={1}
                placeholder="Ej. 5"
                disabled={externoApagado}
                value={f.turnaroundDays}
                onChange={(e) => cambiar({ turnaroundDays: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Costo de maquila, opcional" id="ce-maquila">
              <input
                id="ce-maquila"
                className="ce-control"
                inputMode="decimal"
                placeholder="Ej. $90.00"
                disabled={externoApagado}
                value={f.outsourcingCost}
                onChange={(e) => cambiar({ outsourcingCost: e.target.value })}
              />
            </Campo>
          </div>
        </div>
        <p className="ce-secundario">El resultado puede tardar más. Se avisa al personal y al paciente.</p>
      </>
    )
  }

  function botonEditar(destino: number, nombre: string) {
    return (
      <button type="button" className="ce-enlace" aria-label={`Editar ${nombre}`} onClick={() => irAPaso(destino)}>
        Editar
      </button>
    )
  }

  function renderConfirmacion(f: FormularioEstudio) {
    let precioTexto = ''
    if (creando) {
      const leido = leerPrecio(precio)
      if (leido.ok) precioTexto = `$${Number(leido.valor).toFixed(2)}`
    } else if (estudio !== null) {
      precioTexto = `$${Number(estudio.price).toFixed(2)}`
    }
    return (
      <div className="ce-confirmacion">
        <section aria-labelledby="ce-conf-datos">
          <header>
            <h3 id="ce-conf-datos">Datos del estudio</h3>
            {botonEditar(PASO_DATOS, 'datos del estudio')}
          </header>
          <dl>
            <Dato termino="Clave">{f.code.trim().toUpperCase()}</Dato>
            <Dato termino="Nombre">{f.name.trim()}</Dato>
            <Dato termino="Área">{f.department}</Dato>
            <Dato termino="Estatus">{f.status ? 'Activo' : 'Inactivo'}</Dato>
            <Dato termino="Precio">{precioTexto}</Dato>
          </dl>
        </section>
        <section aria-labelledby="ce-conf-muestra">
          <header>
            <h3 id="ce-conf-muestra">Muestra</h3>
            {botonEditar(PASO_MUESTRA, 'muestra')}
          </header>
          <dl>
            <Dato termino="Tipo de muestra">{f.sampleType}</Dato>
            <Dato termino="Contenedor">{f.containerType || 'Sin contenedor'}</Dato>
            <Dato termino="Volumen">{f.volumen.trim() || 'No especificado'}</Dato>
            <Dato termino="Aplica a">{TEXTO_SEXO[f.genderRestriction] ?? f.genderRestriction}</Dato>
          </dl>
        </section>
        <section aria-labelledby="ce-conf-indicaciones">
          <header>
            <h3 id="ce-conf-indicaciones">Indicaciones</h3>
            {botonEditar(PASO_INDICACIONES, 'indicaciones')}
          </header>
          {f.indicaciones.length === 0 ? (
            <p className="ce-secundario">Sin indicaciones.</p>
          ) : (
            <ul>
              {f.indicaciones.map((indicacion, i) => (
                <li key={`${indicacion.tipo}-${i}`}>{indicacion.texto}</li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="ce-conf-externo">
          <header>
            <h3 id="ce-conf-externo">Laboratorio externo</h3>
            {botonEditar(PASO_EXTERNO, 'laboratorio externo')}
          </header>
          {f.esExterno ? (
            <dl>
              <Dato termino="Laboratorio">{nombreLaboratorio}</Dato>
              <Dato termino="Entrega estimada">{`${f.turnaroundDays} días`}</Dato>
              <Dato termino="Costo de maquila">{f.outsourcingCost.trim() || 'Sin costo registrado'}</Dato>
            </dl>
          ) : (
            <p className="ce-secundario">Se procesa en este laboratorio.</p>
          )}
        </section>
      </div>
    )
  }

  function renderPaso(f: FormularioEstudio) {
    if (paso === PASO_DATOS) return renderDatos(f)
    if (paso === PASO_MUESTRA) return renderMuestra(f)
    if (paso === PASO_INDICACIONES) return renderIndicaciones(f)
    if (paso === PASO_EXTERNO) return renderExterno(f)
    return renderConfirmacion(f)
  }

  const DESCRIPCION_PASO = [
    'La clave y el nombre deben ser únicos en el catálogo.',
    'Qué muestra se toma y a qué pacientes aplica.',
    'Lo que el paciente debe hacer antes de la toma.',
    'Actívalo si el estudio se envía a otro laboratorio.',
    creando ? 'Revisa los datos antes de crear el estudio.' : 'Revisa los cambios antes de guardarlos.',
  ]

  const textoGuardar = creando ? 'Crear estudio' : 'Guardar cambios'

  return (
    <main className="ce-pagina">
      <p className="ce-migas">{migas}</p>

      <div className="ce-cabecera">
        <div className="ce-introduccion">
          <h1>{creando ? 'Nuevo estudio' : 'Editar estudio'}</h1>
          <p className="ce-secundario">{estudio !== null ? `${estudio.code} · ${estudio.name}` : 'Captura el estudio paso a paso.'}</p>
        </div>
        <div className="ce-acciones-cabecera">
          <div className="ce-envoltura-boton">
            <Link className="ce-boton ancho-referencias" to="/resultados/referencias">
              Valores de referencia
            </Link>
          </div>
          <div className="ce-envoltura-boton">
            <Link className="ce-boton" to="/catalogo/estudios/externos">
              Ver estudios externos
            </Link>
          </div>
        </div>
      </div>

      <IndicadorDePasos
        pasos={PASOS}
        actual={creado !== null ? PASO_CONFIRMACION : paso}
        terminado={creado !== null}
        textoTerminado="Estudio creado"
        etiqueta={creando ? 'Pasos para crear el estudio' : 'Pasos para editar el estudio'}
        alcanzable={pasoAlcanzable}
        onIr={irAPaso}
      />

      {error !== '' && <CajaDeError mensaje={error} />}

      {creado !== null ? (
        <section className="ce-tarjeta-paso ce-exito" aria-labelledby="ce-titulo-creado">
          <h2 id="ce-titulo-creado">Estudio creado</h2>
          <p role="status">
            {creado.code} · {creado.name} quedó en el catálogo y registrado en la bitácora.
          </p>
          <div className="ce-botones-pie">
            <Link className="ce-boton" to={RUTA_ESTUDIOS}>
              Ver catálogo de estudios
            </Link>
            <Link className="ce-boton" to={`${RUTA_ESTUDIOS}/${creado.id}/editar`}>
              Editar este estudio
            </Link>
            <button type="button" className="ce-boton primario" onClick={reiniciar}>
              Crear otro estudio
            </button>
          </div>
        </section>
      ) : (
        <form
          className="ce-formulario"
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault()
            if (paso < PASO_CONFIRMACION) avanzar()
            else void guardar()
          }}
        >
          <section className="ce-tarjeta-paso" key={paso} ref={tarjetaRef} aria-labelledby="ce-titulo-paso">
            <div className="ce-encabezado-seccion">
              <h2 id="ce-titulo-paso" tabIndex={-1}>
                {TITULO_PASO[paso]}
              </h2>
              <p className="ce-secundario">{DESCRIPCION_PASO[paso]}</p>
            </div>
            {renderPaso(formulario)}
            {mensajePaso !== '' && (
              <p className="ce-aviso-paso" role="alert">
                {mensajePaso}
              </p>
            )}
          </section>

          {guardado !== '' && (
            <p className="ce-guardado" role="status">
              {guardado}
            </p>
          )}

          <div className="ce-pie-formulario">
            <div className="ce-botones-pie">
              <div className="ce-envoltura-boton">
                <button type="button" className="ce-boton fijo" onClick={retroceder} disabled={paso === PASO_DATOS}>
                  Anterior
                </button>
              </div>
              <div className="ce-atajo">
                <kbd>Esc</kbd>
                <div className="ce-envoltura-boton">
                  <button type="button" className="ce-boton fijo" onClick={cancelar}>
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
            <div className="ce-botones-pie">
              <p className="ce-secundario">{creando ? 'El alta queda en bitácora' : 'Los cambios quedan en bitácora'}</p>
              {paso < PASO_CONFIRMACION ? (
                <div className="ce-atajo">
                  <kbd>Ctrl + Enter</kbd>
                  <div className="ce-envoltura-boton">
                    <button type="submit" className="ce-boton fijo primario">
                      Siguiente
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ce-atajo">
                  <kbd>Ctrl + S</kbd>
                  <div className="ce-envoltura-boton">
                    <button type="submit" className="ce-boton fijo primario" disabled={guardando}>
                      {guardando ? 'Guardando…' : textoGuardar}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      )}
    </main>
  )
}
