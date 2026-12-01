export interface SubmoduloPermiso {
  key: string;
  label: string;
  description: string;
}

export interface ModuloPermisos {
  module: string;
  submodules: SubmoduloPermiso[];
}

export const PERMISO_ADMINISTRACION = 'administracion.usuarios_roles';

/**
 * Catálogo estable de permisos por módulo y submódulo (HU 7.1).
 * Las claves no deben cambiar: son la referencia que consumen los módulos operativos.
 */
export const PERMISOS: ModuloPermisos[] = [
  {
    module: 'Recepción',
    submodules: [
      {
        key: 'recepcion.pacientes_ordenes',
        label: 'Pacientes y órdenes',
        description: 'Registrar pacientes, crear órdenes y consultar su estado.',
      },
    ],
  },
  {
    module: 'Catálogo',
    submodules: [
      {
        key: 'catalogo.estudios_rangos',
        label: 'Estudios y rangos',
        description: 'Administrar estudios, perfiles y rangos de referencia.',
      },
    ],
  },
  {
    module: 'Toma de muestras',
    submodules: [
      {
        key: 'muestras.tubos_etiquetas_rastreo',
        label: 'Tubos, etiquetas y rastreo',
        description: 'Registrar tomas, imprimir etiquetas y rastrear muestras.',
      },
    ],
  },
  {
    module: 'Resultados',
    submodules: [
      {
        key: 'resultados.captura',
        label: 'Captura de resultados',
        description: 'Capturar valores de resultados de los estudios.',
      },
      {
        key: 'resultados.validacion_firma',
        label: 'Validación y firma',
        description: 'Validar y firmar resultados antes de su entrega.',
      },
    ],
  },
  {
    module: 'Administración',
    submodules: [
      {
        key: PERMISO_ADMINISTRACION,
        label: 'Usuarios y roles',
        description: 'Administrar usuarios, roles y permisos del laboratorio.',
      },
    ],
  },
  {
    module: 'Reportes',
    submodules: [
      {
        key: 'reportes.ventas_estadisticas',
        label: 'Ventas y estadísticas',
        description: 'Consultar reportes de ventas, productividad y estadísticas.',
      },
    ],
  },
];

export const CLAVES_PERMISO: ReadonlySet<string> = new Set(
  PERMISOS.flatMap(modulo => modulo.submodules.map(submodulo => submodulo.key)),
);

export function esPermisoValido(clave: unknown): clave is string {
  return typeof clave === 'string' && CLAVES_PERMISO.has(clave);
}

export function catalogoDePermisos(): ModuloPermisos[] {
  return PERMISOS.map(modulo => ({
    module: modulo.module,
    submodules: modulo.submodules.map(submodulo => ({ ...submodulo })),
  }));
}
