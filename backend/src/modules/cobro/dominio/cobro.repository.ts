import type { ActorAuditoria } from '../../auditoria/dominio/auditoria.types';
import type {
  BillingOrder,
  BillingOrderSummary,
  CancellableOrder,
  CancellablePayment,
  CancellationPlan,
  PayableOrder,
  PaymentsPlan,
} from './cobro.types';

export interface CobroRepository {
  findBillingOrder(tenantId: number, orderId: number): Promise<BillingOrder | null>;

  /** Órdenes más recientes de una sucursal; `search` filtra por folio o nombre del paciente. */
  listBillingOrders(tenantId: number, branchId: number | undefined, search: string, limit: number): Promise<BillingOrderSummary[]>;

  registerPayments(
    tenantId: number,
    orderId: number,
    decide: (order: PayableOrder) => PaymentsPlan,
    auditor?: ActorAuditoria,
  ): Promise<void>;

  cancelPayment(
    tenantId: number,
    paymentId: number,
    decide: (payment: CancellablePayment, order: CancellableOrder) => CancellationPlan,
    auditor?: ActorAuditoria,
  ): Promise<number>;
}
