// HU 7.4 · Trazabilidad inviolable por usuario.

export type DatosAuditados = Record<string, unknown>

export interface CambioBitacora {
  campo: string
  antes: unknown
  despues: unknown
}

export interface RegistroBitacora {
  id: number
  secuencia: number
  fecha: string
  usuarioId: number | null
  usuario: string
  cuenta: string
  rol: string | null
  sucursal: string | null
  modulo: string
  accion: string
  entidad: string
  entidadId: number | null
  ordenId: number | null
  folio: string | null
  resumen: string
  antes: DatosAuditados | null
  despues: DatosAuditados | null
  cambios: CambioBitacora[]
  hash: string
}

export interface PaginaBitacora {
  registros: RegistroBitacora[]
  total: number
  pagina: number
  paginas: number
  usuarios: string[]
  sucursales: string[]
}

export interface Integridad {
  integra: boolean
  totalRegistros: number
  protegidaEnBaseDeDatos: boolean
  ultimoHash: string | null
  problema: { secuencia: number | null; motivo: string } | null
  verificadaEn: string
}

export type Periodo = 'hoy' | 'semana' | 'mes' | 'todo'

export interface FiltroBitacora {
  usuario: string
  sucursal: string
  modulo: string
  periodo: Periodo
  orden: string
  pagina: number
}
