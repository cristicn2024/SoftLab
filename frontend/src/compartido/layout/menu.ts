export interface SubElementoMenu {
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
      { etiqueta: 'Nueva orden', ruta: '/recepcion/nueva-orden' },
      { etiqueta: 'Cobro de la orden', ruta: '/ordenes/cobro' },
      { etiqueta: 'Corte de caja', ruta: '/ordenes/corte-caja' }
    ]
  },
  {
    etiqueta: 'Catálogo',
    subelementos: [
      { etiqueta: 'Estudios', ruta: '/catalogo/estudios' },
      { etiqueta: 'Perfiles', ruta: '/catalogo/perfiles' }
    ]
  },
  {
    etiqueta: 'Toma de muestras',
    subelementos: []
  },
  {
    etiqueta: 'Resultados',
    subelementos: [
      { etiqueta: 'Entrega de resultados', ruta: '/resultados/entrega' },
      { etiqueta: 'Captura de resultados', ruta: '/resultados/lista-de-trabajo' },
      { etiqueta: 'Por validar' },
      { etiqueta: 'Envíos' },
      { etiqueta: 'Rangos de referencia', ruta: '/resultados/referencias' },
      { etiqueta: 'Plantilla de informes', ruta: '/resultados/plantillas' }
    ]
  },
  {
    etiqueta: 'Administración',
    subelementos: [
      { etiqueta: 'Usuarios', ruta: '/administracion/usuarios' },
      { etiqueta: 'Roles y permisos', ruta: '/administracion/roles' },
      { etiqueta: 'Bitácora de auditoría', ruta: '/administracion/bitacora' }
    ]
  },
  {
    etiqueta: 'Reportes',
    subelementos: [
      { etiqueta: 'Ventas', ruta: '/reportes/ventas' },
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
