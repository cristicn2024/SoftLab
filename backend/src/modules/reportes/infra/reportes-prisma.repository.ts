import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import { clinicalItemInclude, hasCompleteResults, studiesForItem } from '../../../comun/estudios-orden';
import type { ReleaseUnit, ReportesRepository } from '../dominio/reportes.repository';
import type {
  DeliveryOrderRow,
  ReleaseOrder,
  ReportItem,
  ReportOrder,
  ReportTemplateData,
  VerifiedReport,
} from '../dominio/reportes.types';

class PrismaReleaseUnit implements ReleaseUnit {
  constructor(
    private readonly tx: Prisma.TransactionClient,
    private readonly tenantId: number,
    private readonly orderId: number,
  ) {}

  async findIssuedPdf(): Promise<Buffer | null> {
    const report = await this.tx.orderReport.findFirst({ where: { tenantId: this.tenantId, orderId: this.orderId }, orderBy: { id: 'asc' } });
    return report?.issuedPdf ? Buffer.from(report.issuedPdf, 'base64') : null;
  }

  async saveIssuedPdf(buffer: Buffer): Promise<void> {
    const report = await this.tx.orderReport.findFirst({ where: { tenantId: this.tenantId, orderId: this.orderId }, orderBy: { id: 'asc' } });
    if (!report) throw new Error('Informe no registrado');
    await this.tx.orderReport.update({ where: { id: report.id }, data: { issuedPdf: buffer.toString('base64') } });
  }

  async findOrder(): Promise<ReleaseOrder | null> {
    const order = await this.tx.order.findFirst({
      where: { id: this.orderId, tenantId: this.tenantId },
      include: { items: { include: clinicalItemInclude }, payments: true },
    });
    if (!order) return null;

    const itemPrices: number[] = [];
    for (const item of order.items) itemPrices.push(Number(item.price));
    const payments: { amount: number; cancelled: boolean }[] = [];
    for (const payment of order.payments) payments.push({ amount: Number(payment.amount), cancelled: payment.cancelled });

    return {
      id: order.id,
      status: order.status,
      discountPercent: order.discountPercent,
      resultsDeliveredAt: order.resultsDeliveredAt,
      itemPrices,
      payments,
      resultsComplete: order.items.length > 0 && order.items.every(hasCompleteResults),
    };
  }

  async log(userName: string, action: string, detail: string): Promise<void> {
    await this.tx.paymentLog.create({
      data: { tenantId: this.tenantId, orderId: this.orderId, userName, action, detail },
    });
  }

  async findReportOrder(): Promise<ReportOrder | null> {
    const order = await this.tx.order.findFirst({
      where: { id: this.orderId, tenantId: this.tenantId },
      include: {
        patient: true,
        doctor: true,
        items: { include: clinicalItemInclude },
        tenant: true,
      },
    });
    if (!order) return null;

    const items: ReportItem[] = [];
    for (const item of order.items) {
      for (const study of studiesForItem(item)) {
        const results = item.testResults.filter((result) =>
          result.parameterId === null ? item.testId === study.id : study.parameters.some((p) => p.id === result.parameterId),
        );
        for (const result of results) {
          const snapshot = result.referenceSnapshot ? JSON.parse(result.referenceSnapshot) : null;
          items.push({
            testName: result.parameter?.name ? `${study.name} · ${result.parameter.name}` : study.name,
            profileName: item.profile?.name ?? null,
            referenceRange: snapshot ? snapshot.display ?? null : study.referenceRange,
            unit: snapshot ? snapshot.unit ?? '' : result.parameter?.unit ?? '',
            flag: result.flag ?? null,
            resultValue: result.resultValue ?? null,
            isAlert: result.isAlert,
          });
        }
      }
    }

    return {
      id: order.id,
      folio: order.folio,
      createdAt: order.createdAt,
      tenantName: order.tenant.name,
      tenantSubdomain: order.tenant.subdomain,
      patient: {
        id: order.patient.id,
        firstName: order.patient.firstName,
        lastName: order.patient.lastName,
        birthDate: order.patient.birthDate,
        gender: order.patient.gender,
      },
      doctorName: order.doctor ? order.doctor.name : null,
      items,
    };
  }

  async findDefaultTemplate(): Promise<ReportTemplateData | null> {
    const template = await this.tx.reportTemplate.findFirst({
      where: { tenantId: this.tenantId, isDefault: true },
      orderBy: { version: 'desc' },
    });
    if (!template) return null;
    return {
      id: template.id,
      primaryColor: template.primaryColor,
      logoUrl: template.logoUrl,
      signatureUrl: template.signatureUrl,
      chemistName: template.chemistName,
      chemistCedula: template.chemistCedula,
    };
  }

  async getOrCreateQrToken(templateId: number): Promise<string> {
    const existing = await this.tx.orderReport.findFirst({
      where: { orderId: this.orderId, tenantId: this.tenantId },
    });
    if (existing) return existing.qrToken;

    const created = await this.tx.orderReport.create({
      data: {
        tenantId: this.tenantId,
        orderId: this.orderId,
        templateId,
        qrToken: randomBytes(16).toString('hex'),
      },
    });
    return created.qrToken;
  }

  async markDelivered(deliveredAt: Date): Promise<void> {
    await this.tx.order.update({ where: { id: this.orderId }, data: { resultsDeliveredAt: deliveredAt } });
  }
}

@Injectable()
export class ReportesPrismaRepository implements ReportesRepository {
  constructor(private readonly prisma: PrismaService) {}

  transaction<T>(tenantId: number, orderId: number, work: (unit: ReleaseUnit) => Promise<T>): Promise<T> {
    const prisma = this.prisma;
    async function inTransaction(tx: Prisma.TransactionClient): Promise<T> {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} AND tenant_id = ${tenantId} FOR UPDATE`;
      return work(new PrismaReleaseUnit(tx, tenantId, orderId));
    }
    return prisma.$transaction(inTransaction, { timeout: 60000 });
  }

  async listDeliveryOrders(
    tenantId: number,
    branchId: number | undefined,
    search: string,
    delivered: boolean | undefined,
    limit: number,
  ): Promise<DeliveryOrderRow[]> {
    // Cada palabra debe aparecer en el folio o en el nombre del paciente (así "maria lopez" encuentra a María López).
    const palabras = search.split(/\s+/).filter(Boolean);
    const filtros = palabras.map((palabra) => ({
      OR: [
        { folio: { contains: palabra } },
        { patient: { firstName: { contains: palabra } } },
        { patient: { lastName: { contains: palabra } } },
      ],
    }));
    let entregada = {};
    if (delivered === true) entregada = { resultsDeliveredAt: { not: null } };
    if (delivered === false) entregada = { resultsDeliveredAt: null };
    const orders = await this.prisma.order.findMany({
      where: { tenantId, branchId, status: { not: 'cancelled' }, ...entregada, AND: filtros },
      select: {
        id: true,
        folio: true,
        createdAt: true,
        discountPercent: true,
        resultsDeliveredAt: true,
        patient: { select: { firstName: true, lastName: true } },
        items: { include: clinicalItemInclude },
        payments: { select: { amount: true, cancelled: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return orders.map((order) => {
      let validatedItems = 0;
      for (const item of order.items) {
        // El flujo actual captura resultados sin una etapa separada de validación.
        // Un perfil está completo solo cuando todos sus estudios tienen resultados.
        if (hasCompleteResults(item)) validatedItems++;
      }
      return {
        id: order.id,
        folio: order.folio,
        createdAt: order.createdAt,
        patientName: `${order.patient.firstName} ${order.patient.lastName}`.trim(),
        discountPercent: order.discountPercent,
        itemPrices: order.items.map((item) => Number(item.price)),
        payments: order.payments.map((payment) => ({ amount: Number(payment.amount), cancelled: payment.cancelled })),
        totalItems: order.items.length,
        validatedItems,
        deliveredAt: order.resultsDeliveredAt,
      };
    });
  }

  async findVerified(token: string): Promise<VerifiedReport | null> {
    const report = await this.prisma.orderReport.findUnique({
      where: { qrToken: token },
      include: { order: { include: { patient: true } }, tenant: true },
    });
    if (!report) return null;
    return {
      laboratory: report.tenant.name,
      patient: `${report.order.patient.firstName} ${report.order.patient.lastName}`,
      issuedAt: report.createdAt,
    };
  }
}
