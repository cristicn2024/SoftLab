import type { ActorAuditoria } from '../../auditoria/dominio/auditoria.types';
import type { OrderRecord, ResultChange, SaveEntry } from './worklist.types';

export interface WorklistRepository {
  findReadyOrders(tenantId: number, branchId?: number): Promise<OrderRecord[]>;
  findReadyOrder(tenantId: number, orderId: number): Promise<OrderRecord | null>;
  saveResults(tenantId: number, entries: SaveEntry[], userId?: number | null, actor?: ActorAuditoria): Promise<void>;
  /** HU 7.4 CA3: aplica el cambio y lo registra en la bitácora en la misma transacción. */
  updateResult(tenantId: number, orderId: number, change: ResultChange, actor?: ActorAuditoria): Promise<void>;
}
