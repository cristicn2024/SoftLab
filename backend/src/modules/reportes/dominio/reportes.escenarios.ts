import type { PdfRenderer, ReleaseUnit, ReportesRepository } from './reportes.repository';
import type {
  DeliveryOrderRow,
  ReleaseOrder,
  ReportOrder,
  ReportPdfData,
  ReportTemplateData,
  VerifiedReport,
} from './reportes.types';

export interface StoredOrder {
  release: ReleaseOrder;
  report: ReportOrder;
  qrToken: string | null;
  delivered: Date | null;
  issuedPdf?: Buffer;
  branchId: number;
  totalItems: number;
  validatedItems: number;
}

export interface DeliveryExtras {
  branchId?: number;
  totalItems?: number;
  validatedItems?: number;
}

export interface LogEntry {
  tenantId: number;
  orderId: number;
  userName: string;
  action: string;
  detail: string;
}

export function releaseOrder(id: number, overrides: Partial<ReleaseOrder> = {}): ReleaseOrder {
  return {
    id,
    status: 'completed',
    discountPercent: 0,
    resultsDeliveredAt: null,
    itemPrices: [100],
    payments: [],
    resultsComplete: true,
    ...overrides,
  };
}

export function reportOrder(id: number): ReportOrder {
  return {
    id,
    folio: `SL-${id}`,
    createdAt: new Date(2026, 10, 3, 9, 0),
    tenantName: 'Laboratorio QA',
    tenantSubdomain: 'qa',
    patient: { id: id * 10, firstName: 'Paciente', lastName: `Orden ${id}`, birthDate: new Date(1990, 5, 15), gender: 'F' },
    doctorName: null,
    items: [
      { testName: 'Glucosa', profileName: null, referenceRange: '70 - 99', resultValue: '90', isAlert: false },
      { testName: null, profileName: 'Perfil lipídico', referenceRange: null, resultValue: null, isAlert: true },
      { testName: null, profileName: null, referenceRange: null, resultValue: null, isAlert: false },
    ],
  };
}

export const TEMPLATE: ReportTemplateData = {
  id: 77,
  primaryColor: '#0f766e',
  logoUrl: null,
  signatureUrl: 'firma.png',
  chemistName: 'Laura Méndez',
  chemistCedula: '10458392',
};

export class FakeRenderer implements PdfRenderer {
  readonly received: ReportPdfData[] = [];
  failWith: Error | null = null;

  async render(data: ReportPdfData): Promise<Buffer> {
    if (this.failWith) throw this.failWith;
    this.received.push(data);
    return Buffer.from('pdf');
  }
}

export class FakeRepository implements ReportesRepository {
  readonly logs: LogEntry[] = [];
  readonly orders = new Map<string, StoredOrder>();
  template: ReportTemplateData | null = TEMPLATE;
  readonly verified = new Map<string, VerifiedReport>();

  add(tenantId: number, release: ReleaseOrder, extras: DeliveryExtras = {}) {
    this.orders.set(`${tenantId}:${release.id}`, {
      release,
      report: reportOrder(release.id),
      qrToken: null,
      delivered: release.resultsDeliveredAt,
      branchId: extras.branchId ?? 1,
      totalItems: extras.totalItems ?? release.itemPrices.length,
      validatedItems: extras.validatedItems ?? 0,
    });
  }

  async listDeliveryOrders(
    tenantId: number,
    branchId: number | undefined,
    search: string,
    delivered: boolean | undefined,
    limit: number,
  ): Promise<DeliveryOrderRow[]> {
    const palabras = search.toLowerCase().split(/s+/).filter(Boolean);
    const rows: DeliveryOrderRow[] = [];
    for (const [clave, stored] of this.orders) {
      if (!clave.startsWith(`${tenantId}:`) || stored.release.status === 'cancelled') continue;
      if (branchId !== undefined && stored.branchId !== branchId) continue;
      if (delivered !== undefined && (stored.delivered !== null) !== delivered) continue;
      const patientName = `${stored.report.patient.firstName} ${stored.report.patient.lastName}`;
      const texto = `${stored.report.folio ?? ''} ${patientName}`.toLowerCase();
      if (!palabras.every((palabra) => texto.includes(palabra))) continue;
      rows.push({
        id: stored.release.id,
        folio: stored.report.folio,
        createdAt: stored.report.createdAt,
        patientName,
        discountPercent: stored.release.discountPercent,
        itemPrices: stored.release.itemPrices,
        payments: stored.release.payments,
        totalItems: stored.totalItems,
        validatedItems: stored.validatedItems,
        deliveredAt: stored.delivered,
      });
    }
    // Más recientes primero: en los escenarios, el id mayor es la orden más nueva.
    rows.sort((a, b) => b.id - a.id);
    return rows.slice(0, limit);
  }

  stored(tenantId: number, orderId: number): StoredOrder | undefined {
    return this.orders.get(`${tenantId}:${orderId}`);
  }

  async transaction<T>(tenantId: number, orderId: number, work: (unit: ReleaseUnit) => Promise<T>): Promise<T> {
    const logsBefore = this.logs.length;
    const stored = this.stored(tenantId, orderId);
    const tokenBefore = stored ? stored.qrToken : null;
    const pdfBefore = stored?.issuedPdf;
    const deliveredBefore = stored ? stored.delivered : null;
    const repository = this;

    const unit: ReleaseUnit = {
      async findIssuedPdf() { return stored?.issuedPdf ?? null; },
      async saveIssuedPdf(buffer) { if(stored) stored.issuedPdf = buffer; },
      async findOrder() {
        return stored ? stored.release : null;
      },
      async log(userName, action, detail) {
        repository.logs.push({ tenantId, orderId, userName, action, detail });
      },
      async findReportOrder() {
        return stored ? stored.report : null;
      },
      async findDefaultTemplate() {
        return repository.template;
      },
      async getOrCreateQrToken() {
        if (stored && stored.qrToken === null) stored.qrToken = `token-${orderId}`;
        return stored ? (stored.qrToken as string) : '';
      },
      async markDelivered(deliveredAt) {
        if (stored) stored.delivered = deliveredAt;
      },
    };

    try {
      return await work(unit);
    } catch (error) {
      this.logs.length = logsBefore;
      if (stored) {
        stored.qrToken = tokenBefore;
        stored.delivered = deliveredBefore;
        stored.issuedPdf = pdfBefore;
      }
      throw error;
    }
  }

  async findVerified(token: string): Promise<VerifiedReport | null> {
    return this.verified.get(token) ?? null;
  }
}
