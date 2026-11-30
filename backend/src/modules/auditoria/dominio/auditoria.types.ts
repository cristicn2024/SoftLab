// HU 7.4 · Trazabilidad inviolable por usuario.

export const MODULOS_AUDITADOS = ['cobro', 'resultados'] as const;
export type ModuloAuditado = (typeof MODULOS_AUDITADOS)[number];

export type DatosAuditados = Record<string, unknown>;

/** Quién hace la acción, tal como llega en la sesión. El adaptador lo completa con la base. */
export interface ActorAuditoria {
  usuarioId: number | null;
  nombre: string;
  rol: string | null;
  sucursalId: number | null;
}

/** Lo que pasó: lo arma cada módulo dentro de su propia transacción. */
export interface EventoAuditoria {
  modulo: ModuloAuditado;
  accion: string;
  entidad: string;
  entidadId: number | null;
  ordenId: number | null;
  folio: string | null;
  resumen: string;
  antes: DatosAuditados | null;
  despues: DatosAuditados | null;
  /** Sucursal del registro afectado; se usa solo si no se sabe desde qué sucursal trabaja el usuario. */
  sucursalRespaldoId?: number | null;
}

/** Contenido que entra al hash. Cambiar cualquiera de estos campos rompe la cadena. */
export interface ContenidoAuditoria {
  tenantId: number;
  secuencia: number;
  usuarioId: number | null;
  usuario: string;
  rol: string | null;
  sucursalId: number | null;
  sucursal: string | null;
  modulo: string;
  accion: string;
  entidad: string;
  entidadId: number | null;
  ordenId: number | null;
  folio: string | null;
  resumen: string;
  antes: string | null;
  despues: string | null;
  fecha: Date;
}

export interface RegistroAuditoria extends ContenidoAuditoria {
  id: number;
  hashAnterior: string;
  hash: string;
  /** Cuenta del usuario (parte local de su correo). Solo para mostrar: no forma parte del hash. */
  cuenta?: string | null;
}

export interface CambioAuditado {
  campo: string;
  antes: unknown;
  despues: unknown;
}

export interface RegistroVisible {
  id: number;
  secuencia: number;
  fecha: Date;
  usuarioId: number | null;
  usuario: string;
  cuenta: string;
  rol: string | null;
  sucursal: string | null;
  modulo: string;
  accion: string;
  entidad: string;
  entidadId: number | null;
  ordenId: number | null;
  folio: string | null;
  resumen: string;
  antes: DatosAuditados | null;
  despues: DatosAuditados | null;
  cambios: CambioAuditado[];
  hash: string;
}

export interface FiltroAuditoria {
  usuario: string | null;
  sucursal: string | null;
  modulo: ModuloAuditado | null;
  ordenId: number | null;
  desde: Date | null;
  hasta: Date | null;
  pagina: number;
  porPagina: number;
}

export interface PaginaAuditoria {
  registros: RegistroVisible[];
  total: number;
  pagina: number;
  paginas: number;
  usuarios: string[];
  sucursales: string[];
}

export interface CabezaCadena {
  secuencia: number;
  hash: string;
}

export interface CadenaAuditoria {
  registros: RegistroAuditoria[];
  cabeza: CabezaCadena | null;
  protegidaEnBaseDeDatos: boolean;
}

export interface Integridad {
  integra: boolean;
  totalRegistros: number;
  protegidaEnBaseDeDatos: boolean;
  ultimoHash: string | null;
  problema: { secuencia: number | null; motivo: string } | null;
  verificadaEn: Date;
}
