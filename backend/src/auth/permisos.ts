// Claves de permiso que usan los guards. Son las mismas del catálogo de la HU 7.1
// (modules/roles/dominio/roles.catalogo.ts) y se guardan en role_permissions.
export const PERMISO = {
  recepcion: 'recepcion.pacientes_ordenes',
  catalogo: 'catalogo.estudios_rangos',
  muestras: 'muestras.tubos_etiquetas_rastreo',
  captura: 'resultados.captura',
  validacion: 'resultados.validacion_firma',
  administracion: 'administracion.usuarios_roles',
  reportes: 'reportes.ventas_estadisticas',
} as const;
