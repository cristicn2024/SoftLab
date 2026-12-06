import type { DeliveryOrderRow, ReleaseOrder, ReportOrder, ReportPdfData, ReportTemplateData, VerifiedReport } from './reportes.types';

export interface ReleaseUnit {
  findIssuedPdf(): Promise<Buffer | null>;
  saveIssuedPdf(buffer: Buffer): Promise<void>;
  findOrder(): Promise<ReleaseOrder | null>;
  log(userName: string, action: string, detail: string): Promise<void>;
  findReportOrder(): Promise<ReportOrder | null>;
  findDefaultTemplate(): Promise<ReportTemplateData | null>;
  getOrCreateQrToken(templateId: number): Promise<string>;
  markDelivered(deliveredAt: Date): Promise<void>;
}

export interface ReportesRepository {
  transaction<T>(tenantId: number, orderId: number, work: (unit: ReleaseUnit) => Promise<T>): Promise<T>;
  findVerified(token: string): Promise<VerifiedReport | null>;
  /** Órdenes no canceladas de la sucursal (todas si branchId es undefined), más recientes primero. */
  listDeliveryOrders(
    tenantId: number,
    branchId: number | undefined,
    search: string,
    delivered: boolean | undefined,
    limit: number,
  ): Promise<DeliveryOrderRow[]>;
}

export interface PdfRenderer {
  render(data: ReportPdfData): Promise<Buffer>;
}
