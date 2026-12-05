import { Injectable } from '@nestjs/common';
import type { Order } from '@prisma/client';
import type { ActorAuditoria, DatosAuditados, EventoAuditoria } from '../../auditoria/dominio/auditoria.types';
import { registrarAuditoria } from '../../auditoria/infra/registrar-auditoria';
import { PrismaService } from '../../../prisma/prisma.service';
import { BillingOrderNotFoundError, PaymentNotFoundError } from '../dominio/cobro.errors';
import type { CobroRepository } from '../dominio/cobro.repository';
import type {
  BillingItem,
  BillingLog,
  BillingOrder,
  BillingOrderSummary,
  BillingPayment,
  CancellableOrder,
  CancellablePayment,
  CancellationPlan,
  PayableOrder,
  PaymentsPlan,
} from '../dominio/cobro.types';

function dinero(valor: unknown): string {
  return Number(valor ?? 0).toFixed(2);
}

const SIN_ACTOR: ActorAuditoria = { usuarioId: null, nombre: 'Usuario sin nombre', rol: null, sucursalId: null };

function factura(rfc: string | null, name: string | null, zip: string | null, use: string | null): DatosAuditados | null {
  if (rfc === null) return null;
  return { rfc, nombre: name, codigoPostal: zip, uso: use };
}

/** HU 7.4: estado de cobro de la orden antes del cambio. */
function cobroDe(order: Order): DatosAuditados {
  return {
    total: dinero(order.totalAmount),
    pagado: dinero(order.paidAmount),
    descuentoPorcentaje: order.discountPercent,
    motivoDescuento: order.discountReason,
    autorizoDescuento: order.discountAuthorizedBy,
    factura: factura(order.invoiceRfc, order.invoiceName, order.invoiceZip, order.invoiceUse),
  };
}

function eventoDeCobro(order: Order, plan: PaymentsPlan): EventoAuditoria {
  const antes = cobroDe(order);
  const pagos: DatosAuditados[] = [];
  for (const pago of plan.payments) pagos.push({ metodo: pago.method, monto: pago.amount, referencia: pago.reference });
  let facturaNueva = antes.factura;
  if (plan.order.invoice) {
    facturaNueva = factura(plan.order.invoice.rfc, plan.order.invoice.name, plan.order.invoice.zip, plan.order.invoice.use);
  }
  const despues: DatosAuditados = {
    total: plan.order.totalAmount,
    pagado: plan.order.paidAmount,
    descuentoPorcentaje: plan.order.discountPercent,
    motivoDescuento: plan.order.discountReason,
    autorizoDescuento: plan.order.discountAuthorizedBy,
    factura: facturaNueva,
    pagosRegistrados: pagos,
  };

  let accion = 'Actualizó datos de cobro';
  if (plan.payments.length > 0) accion = 'Registró cobro';
  else if (plan.order.discountPercent !== order.discountPercent) accion = 'Aplicó descuento';

  const partes: string[] = [];
  for (const log of plan.logs) partes.push(`${log.action}: ${log.detail}`);
  return {
    modulo: 'cobro',
    accion,
    entidad: 'orden',
    entidadId: order.id,
    ordenId: order.id,
    folio: order.folio,
    resumen: partes.join(' · ') || accion,
    antes: { ...antes, pagosRegistrados: [] },
    despues,
    sucursalRespaldoId: order.branchId,
  };
}

@Injectable()
export class CobroPrismaRepository implements CobroRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listBillingOrders(tenantId: number, branchId: number | undefined, search: string, limit: number): Promise<BillingOrderSummary[]> {
    // Cada palabra debe aparecer en el folio o en el nombre del paciente (así "maria lopez" encuentra a María López).
    const palabras = search.split(/\s+/).filter(Boolean);
    const filtros = palabras.map((palabra) => ({
      OR: [
        { folio: { contains: palabra } },
        { patient: { firstName: { contains: palabra } } },
        { patient: { lastName: { contains: palabra } } },
      ],
    }));
    const orders = await this.prisma.order.findMany({
      where: { tenantId, branchId, AND: filtros },
      select: {
        id: true, folio: true, status: true, createdAt: true, totalAmount: true, paidAmount: true,
        patient: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return orders.map((order) => ({
      id: order.id,
      folio: order.folio,
      status: order.status,
      createdAt: order.createdAt,
      patientName: `${order.patient.firstName} ${order.patient.lastName}`.trim(),
      total: Number(order.totalAmount),
      paid: Number(order.paidAmount),
    }));
  }

  async findBillingOrder(tenantId: number, orderId: number): Promise<BillingOrder | null> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: {
        patient: true,
        branch: true,
        doctor: { select: { name: true } },
        items: { include: { test: true, profile: true }, orderBy: { id: 'asc' } },
        payments: { orderBy: { id: 'asc' } },
        paymentLogs: { orderBy: { id: 'desc' } },
      },
    });
    if (!order) return null;

    const items: BillingItem[] = [];
    for (const item of order.items) {
      let code = '';
      let name = '';
      if (item.test) {
        code = item.test.code;
        name = item.test.name;
      } else if (item.profile) {
        code = item.profile.code;
        name = item.profile.name;
      }
      items.push({ code, name, price: Number(item.price) });
    }

    const payments: BillingPayment[] = [];
    for (const payment of order.payments) {
      payments.push({
        id: payment.id,
        method: payment.method,
        amount: Number(payment.amount),
        reference: payment.reference,
        createdBy: payment.createdBy,
        createdAt: payment.createdAt,
        cancelled: payment.cancelled,
        cancelReason: payment.cancelReason,
      });
    }

    const logs: BillingLog[] = [];
    for (const log of order.paymentLogs) {
      logs.push({ userName: log.userName, action: log.action, detail: log.detail, createdAt: log.createdAt });
    }

    return {
      id: order.id,
      folio: order.folio,
      status: order.status,
      patient: {
        id: order.patient.id,
        firstName: order.patient.firstName,
        lastName: order.patient.lastName,
        birthDate: order.patient.birthDate,
        gender: order.patient.gender,
      },
      // La captura de órdenes guarda el médico en doctorId; doctorName (texto libre) queda solo como respaldo.
      doctorName: order.doctor?.name ?? order.doctorName,
      branch: { id: order.branch.id, name: order.branch.name },
      items,
      discountPercent: order.discountPercent,
      discountReason: order.discountReason,
      discountAuthorizedBy: order.discountAuthorizedBy,
      invoiceRfc: order.invoiceRfc,
      invoiceName: order.invoiceName,
      invoiceZip: order.invoiceZip,
      invoiceUse: order.invoiceUse,
      resultsDeliveredAt: order.resultsDeliveredAt,
      payments,
      logs,
    };
  }

  async registerPayments(
    tenantId: number,
    orderId: number,
    decide: (order: PayableOrder) => PaymentsPlan,
    auditor: ActorAuditoria = SIN_ACTOR,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} AND tenant_id = ${tenantId} FOR UPDATE`;
      const order = await tx.order.findFirst({
        where: { id: orderId, tenantId },
        include: { items: true, payments: true },
      });
      if (!order) throw new BillingOrderNotFoundError();

      const itemPrices: number[] = [];
      for (const item of order.items) itemPrices.push(Number(item.price));
      const payments: { amount: number; cancelled: boolean }[] = [];
      for (const payment of order.payments) {
        payments.push({ amount: Number(payment.amount), cancelled: payment.cancelled });
      }

      const plan = decide({
        id: order.id,
        branchId: order.branchId,
        discountPercent: order.discountPercent,
        discountReason: order.discountReason,
        discountAuthorizedBy: order.discountAuthorizedBy,
        resultsDeliveredAt: order.resultsDeliveredAt,
        itemPrices,
        payments,
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          discountPercent: plan.order.discountPercent,
          discountReason: plan.order.discountReason,
          discountAuthorizedBy: plan.order.discountAuthorizedBy,
          totalAmount: plan.order.totalAmount,
          paidAmount: plan.order.paidAmount,
          ...(plan.order.invoice
            ? {
                invoiceRfc: plan.order.invoice.rfc,
                invoiceName: plan.order.invoice.name,
                invoiceZip: plan.order.invoice.zip,
                invoiceUse: plan.order.invoice.use,
              }
            : {}),
        },
      });

      for (const payment of plan.payments) {
        await tx.payment.create({
          data: {
            tenantId,
            orderId: order.id,
            branchId: order.branchId,
            method: payment.method,
            amount: payment.amount,
            reference: payment.reference,
            createdBy: payment.createdBy,
          },
        });
      }

      for (const log of plan.logs) {
        await tx.paymentLog.create({
          data: { tenantId, orderId: order.id, userName: plan.userName, action: log.action, detail: log.detail },
        });
      }

      // HU 7.4 CA1: el cobro queda en la bitácora inviolable con usuario, hora, sucursal y qué cambió.
      await registrarAuditoria(tx, tenantId, auditor, eventoDeCobro(order, plan));
    });
  }

  async cancelPayment(
    tenantId: number,
    paymentId: number,
    decide: (payment: CancellablePayment, order: CancellableOrder) => CancellationPlan,
    auditor: ActorAuditoria = SIN_ACTOR,
  ): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const found = await tx.payment.findFirst({ where: { id: paymentId, tenantId } });
        if (!found) throw new PaymentNotFoundError();

        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${found.orderId} AND tenant_id = ${tenantId} FOR UPDATE`;
        const payment = await tx.payment.findFirst({ where: { id: found.id, tenantId } });
        const order = await tx.order.findUniqueOrThrow({ where: { id: found.orderId } });

        const plan = decide(
          {
            id: found.id,
            orderId: found.orderId,
            method: found.method,
            amount: Number(found.amount),
            cancelled: payment === null || payment.cancelled,
          },
          { id: order.id, paidAmount: Number(order.paidAmount), resultsDeliveredAt: order.resultsDeliveredAt },
        );

        await tx.payment.update({
          where: { id: plan.paymentId },
          data: {
            cancelled: true,
            cancelReason: plan.reason,
            cancelledBy: plan.cancelledBy,
            cancelledAt: plan.cancelledAt,
          },
        });
        await tx.order.update({ where: { id: plan.orderId }, data: { paidAmount: plan.newPaidAmount } });
        await tx.paymentLog.create({
          data: {
            tenantId,
            orderId: plan.orderId,
            userName: plan.log.userName,
            action: plan.log.action,
            detail: plan.log.detail,
          },
        });

        // HU 7.4 CA1: la cancelación queda en la bitácora inviolable.
        const pago = { id: found.id, metodo: found.method, monto: dinero(found.amount) };
        await registrarAuditoria(tx, tenantId, auditor, {
          modulo: 'cobro',
          accion: 'Canceló pago',
          entidad: 'pago',
          entidadId: found.id,
          ordenId: order.id,
          folio: order.folio,
          resumen: `${plan.log.action}: ${plan.log.detail}`,
          antes: { pago: { ...pago, cancelado: false }, pagadoOrden: dinero(order.paidAmount) },
          despues: { pago: { ...pago, cancelado: true, motivo: plan.reason }, pagadoOrden: plan.newPaidAmount },
          sucursalRespaldoId: order.branchId,
        });
        return plan.orderId;
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}
