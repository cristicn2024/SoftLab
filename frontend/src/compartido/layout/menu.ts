export const P = {
  recepcion: 'recepcion.pacientes_ordenes',
  catalogo: 'catalogo.estudios_rangos',
  muestras: 'muestras.tubos_etiquetas_rastreo',
  captura: 'resultados.captura',
  validacion: 'resultados.validacion_firma',
  administracion: 'administracion.usuarios_roles',
  reportes: 'reportes.ventas_estadisticas',
}

export function tienePermiso(permisos: string[], requerido?: string | string[]) {
  if (!requerido) return false
  const lista = typeof requerido === 'string' ? [requerido] : requerido
  return lista.some(p => permisos.includes(p))
}

export interface SubElementoMenu {
  // Basta con tener uno de los permisos (claves de la HU 7.1).
  permiso?: string | string[]
  etiqueta: string
  ruta?: string
}

export interface ElementoMenu {
  etiqueta: string
  ruta?: string
  subelementos: SubElementoMenu[]
}

export const MENU: ElementoMenu[] = [
  {
    etiqueta: 'Recepción',
    subelementos: [
      { etiqueta: 'Pacientes' },
      { etiqueta: 'Nueva orden', permiso: P.recepcion, ruta: '/recepcion/nueva-orden' },
      { etiqueta: 'Cobro de la orden', permiso: P.recepcion, ruta: '/ordenes/cobro' },
      { etiqueta: 'Corte de caja', permiso: P.recepcion, ruta: '/ordenes/corte-caja' }
    ]
  },
  {
    etiqueta: 'Catálogo',
    subelementos: [
      { etiqueta: 'Estudios', permiso: P.catalogo, ruta: '/catalogo/estudios' },
      { etiqueta: 'Perfiles', permiso: P.catalogo, ruta: '/catalogo/perfiles' }
    ]
  },
  {
    etiqueta: 'Toma de muestras',
    subelementos: []
  },
  {
    etiqueta: 'Resultados',
    subelementos: [
      { etiqueta: 'Entrega de resultados', permiso: [P.recepcion, P.validacion], ruta: '/resultados/entrega' },
      { etiqueta: 'Captura de resultados', permiso: [P.captura, P.validacion], ruta: '/resultados/lista-de-trabajo' },
      { etiqueta: 'Por validar' },
      { etiqueta: 'Envíos' },
      { etiqueta: 'Rangos de referencia', permiso: P.catalogo, ruta: '/resultados/referencias' },
      { etiqueta: 'Plantilla de informes', permiso: P.validacion, ruta: '/resultados/plantillas' }
    ]
  },
  {
    etiqueta: 'Administración',
    subelementos: [
      { etiqueta: 'Usuarios', permiso: P.administracion, ruta: '/administracion/usuarios' },
      { etiqueta: 'Roles y permisos', permiso: P.administracion, ruta: '/administracion/roles' },
      { etiqueta: 'Bitácora de auditoría', permiso: P.administracion, ruta: '/administracion/bitacora' },
      { etiqueta: 'Acceso por sucursal', permiso: P.administracion, ruta: '/administracion/acceso-sucursales' }
    ]
  },
  {
    etiqueta: 'Reportes',
    subelementos: [
      { etiqueta: 'Ventas', permiso: P.reportes, ruta: '/reportes/ventas' },
      { etiqueta: 'Top de estudios' },
      { etiqueta: 'Pacientes atendidos' },
      { etiqueta: 'Sucursales' },
      { etiqueta: 'Médicos remitentes' }
    ]
  }
]

export function elementoActivo(pathname: string): ElementoMenu | undefined {
  return MENU.find((item) =>
    item.subelementos.some((sub) => sub.ruta && pathname.startsWith(sub.ruta))
  )
}

const paginas = MENU.flatMap(item => item.subelementos)

export function panelInicial(permisos: string[]) {
  const pagina = paginas.find(p => p.ruta && tienePermiso(permisos, p.permiso))
  return pagina?.ruta ?? '/panel'
}

export function rutaPermitida(pathname: string, permisos: string[]) {
  if (pathname === '/resultados/ejemplo') return tienePermiso(permisos, [P.captura, P.validacion])
  return paginas.some(p => p.ruta && tienePermiso(permisos, p.permiso)
    && (pathname === p.ruta || pathname.startsWith(p.ruta + '/')))
}
