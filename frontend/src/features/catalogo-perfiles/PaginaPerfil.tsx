import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../compartido/api'
import { Cargando } from '../../compartido/Cargando'
import { IndicadorDePasos, type PasoAsistente } from '../../compartido/IndicadorDePasos'
import {
  alternarEstudio,
  filtrarEstudios,
  formatoPesos,
  formularioACuerpo,
  formularioVacio,
  PASO_CONFIRMACION,
  PASO_DATOS,
  PASO_ESTUDIOS,
  PASO_PRECIO,
  perfilAFormulario,
  problemaDePaso,
  sumaEnCentavos,
  type EstudioDelCatalogo,
  type FormularioPerfil,
  type PerfilDelCatalogo,
} from './formularioPerfil'
import { leerPrecio } from '../catalogo-estudios/formularioEstudio'
import { crearPerfil, guardarPerfil, obtenerCatalogo } from './servicio'
import '../catalogo-estudios/catalogo-estudios.css'
import './perfiles.css'

const RUTA_PERFILES = '/catalogo/perfiles'

const PASOS: PasoAsistente[] = [
  { titulo: 'Datos', descripcion: 'Clave, nombre y estatus' },
  { titulo: 'Estudios', descripcion: 'Qué incluye el perfil' },
  { titulo: 'Precio', descripcion: 'Precio del paquete' },
  { titulo: 'Confirmación', descripcion: 'Revisa y guarda' },
]

const TITULO_PASO = ['Datos del perfil', 'Estudios del perfil', 'Precio', 'Confirmación']

function Campo({ etiqueta, id, ayuda, children }: { etiqueta: string; id: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className={ayuda === undefined ? 'ce-campo' : 'ce-campo con-ayuda'}>
      <label className="ce-etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="ce-foco">{children}</div>
      {ayuda !== undefined && <p className="ce-ayuda">{ayuda}</p>}
    </div>
  )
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

// /catalogo/perfiles/nuevo crea y /catalogo/perfiles/:idPerfil/editar edita; la key reinicia el asistente
// al pasar de una ruta a otra (por ejemplo, de "perfil creado" a "editar este perfil").
export default function PaginaPerfil() {
  const { idPerfil } = useParams()
  return <AsistentePerfil key={idPerfil ?? 'nuevo'} idPerfil={idPerfil} />
}

function AsistentePerfil({ idPerfil }: { idPerfil: string | undefined }) {
  const navegar = useNavigate()
  const creando = idPerfil === undefined
  const id = Number(idPerfil)

  const [cargando, setCargando] = useState(true)
  const [estudios, setEstudios] = useState<EstudioDelCatalogo[]>([])
  const [perfil, setPerfil] = useState<PerfilDelCatalogo | null>(null)
  const [formulario, setFormulario] = useState<FormularioPerfil | null>(null)
  const [inicial, setInicial] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [error, setError] = useState('')
  const [guardado, setGuardado] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [creado, setCreado] = useState<PerfilDelCatalogo | null>(null)
  const [paso, setPaso] = useState(PASO_DATOS)
  const [intentoAvanzar, setIntentoAvanzar] = useState(false)

  const tarjetaRef = useRef<HTMLElement>(null)
  const primerRender = useRef(true)

  useEffect(() => {
    let activo = true
    obtenerCatalogo()
      .then((catalogo) => {
        if (!activo) return
        setEstudios(catalogo.studies)
        if (creando) {
          const vacio = formularioVacio()
          setFormulario(vacio)
          setInicial(JSON.stringify(vacio))
        } else {
          const encontrado = catalogo.profiles.find((p) => p.id === id) ?? null
          if (encontrado === null) {
            setError('No existe el perfil en este laboratorio.')
          } else {
            const cargado = perfilAFormulario(encontrado)
            setPerfil(encontrado)
            setFormulario(cargado)
            setInicial(JSON.stringify(cargado))
          }
        }
        setCargando(false)
      })
      .catch((e: unknown) => {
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
    const control = tarjeta.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled)') ?? tarjeta.querySelector<HTMLElement>('h2')
    control?.focus()
  }, [paso])

  function problemaDelPaso(indice: number): string {
    if (formulario === null) return ''
    return problemaDePaso(formulario, indice)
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

  function cambiar(cambios: Partial<FormularioPerfil>) {
    if (formulario === null) return
    setFormulario({ ...formulario, ...cambios })
    setGuardado('')
  }

  function hayCambios(): boolean {
    if (formulario === null || creado !== null) return false
    return JSON.stringify(formulario) !== inicial
  }

  function cancelar() {
    if (hayCambios() && !window.confirm('¿Salir sin guardar? Se perderán los cambios capturados.')) return
    navegar(RUTA_PERFILES)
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
    const cuerpo = formularioACuerpo(formulario)
    if (cuerpo === null) return
    setGuardando(true)
    try {
      if (creando) {
        setCreado(await crearPerfil(cuerpo))
        return
      }
      if (perfil === null) return
      await guardarPerfil(perfil.id, cuerpo)
      const catalogo = await obtenerCatalogo()
      setEstudios(catalogo.studies)
      const actualizado = catalogo.profiles.find((p) => p.id === perfil.id)
      if (actualizado !== undefined) {
        const recargado = perfilAFormulario(actualizado)
        setPerfil(actualizado)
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
    setCreado(null)
    setError('')
    setBusqueda('')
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

  let migas = 'Catálogo clínico / Perfiles / Nuevo'
  if (perfil !== null) migas = `Catálogo clínico / Perfiles / ${perfil.code} / Editar`
  else if (!creando) migas = 'Catálogo clínico / Perfiles / Editar'

  if (cargando) {
    return (
      <main className="ce-pagina">
        <Cargando mensaje={creando ? 'Preparando el formulario…' : 'Cargando perfil…'} />
      </main>
    )
  }

  if (formulario === null) {
    return (
      <main className="ce-pagina">
        <p className="ce-migas">{migas}</p>
        <CajaDeError mensaje={error} />
        <Link className="ce-boton fijo" to={RUTA_PERFILES}>
          Volver a perfiles
        </Link>
      </main>
    )
  }

  const elegidos = estudios.filter((estudio) => formulario.testIds.includes(estudio.id))
  const suma = sumaEnCentavos(estudios, formulario.testIds)
  const inactivos = elegidos.filter((estudio) => !estudio.status)
  const mensajePaso = intentoAvanzar ? problemaDelPaso(paso) : ''

  function resumenElegidos() {
    return (
      <p className="pf-resumen" aria-live="polite">
        <strong>
          {elegidos.length} {elegidos.length === 1 ? 'estudio seleccionado' : 'estudios seleccionados'}
        </strong>
        <span>Suma por separado: {formatoPesos(suma)}</span>
      </p>
    )
  }

  function renderDatos(f: FormularioPerfil) {
    return (
      <div className="ce-campos">
        <div className="ce-fila-campos">
          <Campo etiqueta="Clave única *" id="pf-clave">
            <input id="pf-clave" className="ce-control" maxLength={30} placeholder="Ej. PQ-LIP" value={f.code} onChange={(e) => cambiar({ code: e.target.value })} />
          </Campo>
          <Campo etiqueta="Estatus *" id="pf-estatus">
            <div className="ce-selector">
              <select id="pf-estatus" className="ce-control" value={String(f.status)} onChange={(e) => cambiar({ status: e.target.value === 'true' })}>
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </select>
            </div>
          </Campo>
        </div>
        <Campo etiqueta="Nombre del perfil *" id="pf-nombre">
          <input id="pf-nombre" className="ce-control" maxLength={150} placeholder="Ej. Perfil lipídico completo" value={f.name} onChange={(e) => cambiar({ name: e.target.value })} />
        </Campo>
      </div>
    )
  }

  function renderEstudios(f: FormularioPerfil) {
    const visibles = filtrarEstudios(estudios, busqueda)
    return (
      <>
        <input
          className="ce-control"
          type="search"
          aria-label="Buscar estudio por clave o nombre"
          placeholder="Buscar estudio por clave o nombre"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        {resumenElegidos()}
        <fieldset className="pf-lista">
          <legend className="pf-oculto">Estudios del perfil</legend>
          {visibles.length === 0 && <p className="ce-secundario">Ningún estudio coincide con la búsqueda.</p>}
          {visibles.map((estudio) => {
            const marcado = f.testIds.includes(estudio.id)
            return (
              <label key={estudio.id} className={marcado ? 'pf-estudio pf-marcado' : 'pf-estudio'}>
                <input type="checkbox" checked={marcado} onChange={() => cambiar({ testIds: alternarEstudio(f.testIds, estudio.id) })} />
                <span className="ce-mono">{estudio.code}</span>
                <span className="pf-nombre">
                  {estudio.name}
                  {!estudio.status && <span className="pf-inactivo">Inactivo</span>}
                </span>
                <span className="pf-precio">{formatoPesos(Math.round(Number(estudio.price) * 100))}</span>
              </label>
            )
          })}
        </fieldset>
        {inactivos.length > 0 && <p className="pf-aviso">Este perfil incluye estudios inactivos: {inactivos.map((e) => e.name).join(', ')}.</p>}
      </>
    )
  }

  function renderPrecio(f: FormularioPerfil) {
    const leido = leerPrecio(f.price)
    let comparacion = ''
    if (leido.ok && suma > 0) {
      const precio = Math.round(Number(leido.valor) * 100)
      if (precio < suma) comparacion = `El paciente ahorra ${formatoPesos(suma - precio)} (${Math.round(((suma - precio) / suma) * 100)}%) frente a los estudios por separado.`
      else if (precio > suma) comparacion = `El perfil cuesta ${formatoPesos(precio - suma)} más que los estudios por separado.`
      else comparacion = 'El perfil cuesta lo mismo que los estudios por separado.'
    }
    return (
      <div className="ce-campos">
        {resumenElegidos()}
        <div className="ce-fila-campos">
          <Campo etiqueta="Precio del perfil *" id="pf-precio" ayuda="Lo que se cobra al agregar el perfil a una orden.">
            <input id="pf-precio" className="ce-control" inputMode="decimal" placeholder={`Ej. ${formatoPesos(suma)}`} value={f.price} onChange={(e) => cambiar({ price: e.target.value })} />
          </Campo>
          <div className="pf-usar-suma">
            <button type="button" className="ce-enlace" onClick={() => cambiar({ price: (suma / 100).toFixed(2) })}>
              Usar la suma ({formatoPesos(suma)})
            </button>
          </div>
        </div>
        {comparacion !== '' && <p className="pf-comparacion">{comparacion}</p>}
      </div>
    )
  }

  function botonEditar(destino: number, nombre: string) {
    return (
      <button type="button" className="ce-enlace" aria-label={`Editar ${nombre}`} onClick={() => irAPaso(destino)}>
        Editar
      </button>
    )
  }

  function renderConfirmacion(f: FormularioPerfil) {
    const leido = leerPrecio(f.price)
    return (
      <div className="ce-confirmacion">
        <section aria-labelledby="pf-conf-datos">
          <header>
            <h3 id="pf-conf-datos">Datos del perfil</h3>
            {botonEditar(PASO_DATOS, 'datos del perfil')}
          </header>
          <dl>
            <Dato termino="Clave">{f.code.trim().toUpperCase()}</Dato>
            <Dato termino="Nombre">{f.name.trim()}</Dato>
            <Dato termino="Estatus">{f.status ? 'Activo' : 'Inactivo'}</Dato>
          </dl>
        </section>
        <section aria-labelledby="pf-conf-precio">
          <header>
            <h3 id="pf-conf-precio">Precio</h3>
            {botonEditar(PASO_PRECIO, 'precio')}
          </header>
          <dl>
            <Dato termino="Precio del perfil">{leido.ok ? formatoPesos(Math.round(Number(leido.valor) * 100)) : ''}</Dato>
            <Dato termino="Por separado">{formatoPesos(suma)}</Dato>
          </dl>
        </section>
        <section aria-labelledby="pf-conf-estudios">
          <header>
            <h3 id="pf-conf-estudios">
              {elegidos.length} {elegidos.length === 1 ? 'estudio' : 'estudios'}
            </h3>
            {botonEditar(PASO_ESTUDIOS, 'estudios')}
          </header>
          <ul>
            {elegidos.map((estudio) => (
              <li key={estudio.id}>
                {estudio.code} · {estudio.name}
                {!estudio.status && ' (inactivo)'}
              </li>
            ))}
          </ul>
        </section>
      </div>
    )
  }

  function renderPaso(f: FormularioPerfil) {
    if (paso === PASO_DATOS) return renderDatos(f)
    if (paso === PASO_ESTUDIOS) return renderEstudios(f)
    if (paso === PASO_PRECIO) return renderPrecio(f)
    return renderConfirmacion(f)
  }

  const DESCRIPCION_PASO = [
    'La clave y el nombre deben ser únicos en el catálogo.',
    'Marca los estudios que incluye el perfil. Puedes buscarlos por clave o nombre.',
    'Compara con lo que costarían los estudios por separado.',
    creando ? 'Revisa los datos antes de crear el perfil.' : 'Revisa los cambios antes de guardarlos.',
  ]

  return (
    <main className="ce-pagina">
      <p className="ce-migas">{migas}</p>

      <div className="ce-cabecera">
        <div className="ce-introduccion">
          <h1>{creando ? 'Nuevo perfil' : 'Editar perfil'}</h1>
          <p className="ce-secundario">{perfil !== null ? `${perfil.code} · ${perfil.name}` : 'Un perfil agrupa varios estudios con un solo precio.'}</p>
        </div>
      </div>

      <IndicadorDePasos
        pasos={PASOS}
        actual={creado !== null ? PASO_CONFIRMACION : paso}
        terminado={creado !== null}
        textoTerminado="Perfil creado"
        etiqueta={creando ? 'Pasos para crear el perfil' : 'Pasos para editar el perfil'}
        alcanzable={pasoAlcanzable}
        onIr={irAPaso}
      />

      {error !== '' && <CajaDeError mensaje={error} />}

      {creado !== null ? (
        <section className="ce-tarjeta-paso ce-exito" aria-labelledby="pf-titulo-creado">
          <h2 id="pf-titulo-creado">Perfil creado</h2>
          <p role="status">
            {creado.code} · {creado.name} quedó en el catálogo y registrado en la bitácora.
          </p>
          <div className="ce-botones-pie">
            <Link className="ce-boton" to={RUTA_PERFILES}>
              Ver catálogo de perfiles
            </Link>
            <Link className="ce-boton" to={`${RUTA_PERFILES}/${creado.id}/editar`}>
              Editar este perfil
            </Link>
            <button type="button" className="ce-boton primario" onClick={reiniciar}>
              Crear otro perfil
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
          <section className="ce-tarjeta-paso" key={paso} ref={tarjetaRef} aria-labelledby="pf-titulo-paso">
            <div className="ce-encabezado-seccion">
              <h2 id="pf-titulo-paso" tabIndex={-1}>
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
                      {guardando ? 'Guardando…' : creando ? 'Crear perfil' : 'Guardar cambios'}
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
