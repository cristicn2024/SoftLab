import type { CadenaAuditoria, FiltroAuditoria, RegistroAuditoria } from './auditoria.types';

/**
 * Solo lectura a propósito (HU 7.4 CA2): no hay métodos para modificar ni borrar la bitácora.
 * Los registros se escriben con `registrarAuditoria` dentro de la transacción de cada acción.
 */
export interface AuditoriaRepository {
  listar(tenantId: number, filtro: FiltroAuditoria): Promise<{ registros: RegistroAuditoria[]; total: number }>;
  usuarios(tenantId: number): Promise<string[]>;
  sucursales(tenantId: number): Promise<string[]>;
  cadena(tenantId: number): Promise<CadenaAuditoria>;
}
