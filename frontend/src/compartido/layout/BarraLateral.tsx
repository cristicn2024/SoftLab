import { useSesionActiva } from '../sesionContext'
import { useState, useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { elementoActivo, MENU, tienePermiso } from './menu'
import type { ElementoMenu, SubElementoMenu } from './menu'

function SubElemento({ elemento, ruta }: { elemento: SubElementoMenu; ruta: string }) {
  if (elemento.ruta === undefined) {
    return <span>{elemento.etiqueta}</span>
  }

  let clase = ''
  if (ruta.startsWith(elemento.ruta)) clase = 'activo'

  return (
    <Link to={elemento.ruta} className={clase}>
      {elemento.etiqueta}
    </Link>
  )
}

function Modulo({ elemento, esActivoRuta, ruta }: { elemento: ElementoMenu; esActivoRuta: boolean; ruta: string }) {
  const [desplegado, setDesplegado] = useState(esActivoRuta)

  // Expandir automáticamente si la URL activa cambia a este módulo
  useEffect(() => {
    if (esActivoRuta) setDesplegado(true)
  }, [esActivoRuta])

  let clase = 'sl-item'
  if (esActivoRuta) clase = 'sl-item activo'

  const toggleDesplegar = () => {
    setDesplegado(!desplegado)
  }

  let boton = (
    <button type="button" className={clase} onClick={toggleDesplegar}>
      {elemento.etiqueta}
      <span>{desplegado ? '˅' : '›'}</span>
    </button>
  )

  if (elemento.ruta !== undefined) {
    boton = (
      <Link to={elemento.ruta} className={clase}>
        {elemento.etiqueta}
        <span>›</span>
      </Link>
    )
  }

  const subelementos: ReactNode[] = []
  if (desplegado && elemento.subelementos) {
    for (const subelemento of elemento.subelementos) {
      subelementos.push(
        <SubElemento key={subelemento.etiqueta} elemento={subelemento} ruta={ruta} />
      )
    }
  }

  return (
    <section className="sl-modulo">
      {boton}
      {subelementos.length > 0 && <div className="sl-subnav">{subelementos}</div>}
    </section>
  )
}

export function BarraLateral() {
  const { pathname } = useLocation()
  const { permisos } = useSesionActiva()
  const activo = elementoActivo(pathname)

  const modulos: ReactNode[] = []
  for (const elemento of MENU) {
    const visibles = elemento.subelementos.filter(s => tienePermiso(permisos, s.permiso))
    if (!visibles.length) continue
    modulos.push(
      <Modulo
        key={elemento.etiqueta}
        elemento={{ ...elemento, subelementos: visibles }}
        esActivoRuta={activo === elemento}
        ruta={pathname}
      />
    )
  }

  return (
    <aside className="sl-sidebar">
      <div className="sl-marca">SoftLab</div>
      <nav aria-label="Menú principal">{modulos}</nav>
    </aside>
  )
}