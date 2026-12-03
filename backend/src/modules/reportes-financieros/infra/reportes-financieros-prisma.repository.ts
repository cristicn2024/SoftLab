import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { ReportesFinancierosRepository } from '../dominio/reportes-financieros.repository';
import type { MetodoDePago, OrdenConSaldo, PagoRegistrado, SucursalDeReporte } from '../dominio/reportes-financieros.types';

function aCentavos(valor: { toString(): string }): number {
  return Math.round(Number(valor.toString()) * 100);
}

@Injectable()
export class ReportesFinancierosPrismaRepository implements ReportesFinancierosRepository {
  constructor(private readonly prisma: PrismaService) {}

  async nombreDelLaboratorio(tenantId: number): Promise<string | null> {
    const laboratorio = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
    return laboratorio?.name ?? null;
  }

  sucursales(tenantId: number): Promise<SucursalDeReporte[]> {
    return this.prisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  async pagos(tenantId: number, inicio: Date, fin: Date, branchId?: number, method?: MetodoDePago): Promise<PagoRegistrado[]> {
    const filas = await this.prisma.payment.findMany({
      where: {
        tenantId,
        cancelled: false,
        createdAt: { gte: inicio, lt: fin },
        ...(branchId !== undefined ? { branchId } : {}),
        ...(method !== undefined ? { method } : {}),
      },
      select: { orderId: true, method: true, amount: true, createdAt: true },
    });
    return filas.map((fila) => ({
      orderId: fila.orderId,
      method: fila.method,
      amount: aCentavos(fila.amount),
      createdAt: fila.createdAt,
    }));
  }

  async ordenes(tenantId: number, inicio: Date, fin: Date, branchId?: number): Promise<OrdenConSaldo[]> {
    const filas = await this.prisma.order.findMany({
      where: {
        tenantId,
        status: { not: 'cancelled' },
        createdAt: { gte: inicio, lt: fin },
        ...(branchId !== undefined ? { branchId } : {}),
      },
      select: {
        id: true,
        totalAmount: true,
        payments: { where: { cancelled: false }, select: { amount: true } },
      },
    });
    return filas.map((fila) => {
      let pagado = 0;
      for (const pago of fila.payments) pagado += aCentavos(pago.amount);
      return { orderId: fila.id, total: aCentavos(fila.totalAmount), pagado };
    });
  }
}
