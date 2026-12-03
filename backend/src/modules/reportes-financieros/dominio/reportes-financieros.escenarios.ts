import type { ReportesFinancierosRepository } from './reportes-financieros.repository';
import type { MetodoDePago, OrdenConSaldo, PagoRegistrado, SucursalDeReporte } from './reportes-financieros.types';

interface PagoFalso extends PagoRegistrado {
  tenantId: number;
  branchId: number;
  cancelled: boolean;
}

interface OrdenFalsa extends OrdenConSaldo {
  tenantId: number;
  branchId: number;
  createdAt: Date;
  cancelled: boolean;
}

/** Repositorio en memoria para pruebas de la HU 9.1. Montos en pesos al agregar, centavos al guardar. */
export class FakeReportesFinancierosRepository implements ReportesFinancierosRepository {
  laboratorios = new Map<number, string>();
  sucursalesGuardadas: (SucursalDeReporte & { tenantId: number })[] = [];
  pagosGuardados: PagoFalso[] = [];
  ordenesGuardadas: OrdenFalsa[] = [];
  private siguienteOrden = 1;

  agregarOrden(datos: {
    tenantId?: number;
    branchId: number;
    fecha: Date;
    total: number;
    cancelada?: boolean;
    pagos?: { method: MetodoDePago; amount: number; fecha?: Date; cancelado?: boolean }[];
  }): number {
    const orderId = this.siguienteOrden++;
    const tenantId = datos.tenantId ?? 1;
    let pagado = 0;
    for (const pago of datos.pagos ?? []) {
      const centavos = Math.round(pago.amount * 100);
      if (!pago.cancelado) pagado += centavos;
      this.pagosGuardados.push({
        tenantId,
        branchId: datos.branchId,
        orderId,
        method: pago.method,
        amount: centavos,
        createdAt: pago.fecha ?? datos.fecha,
        cancelled: pago.cancelado ?? false,
      });
    }
    this.ordenesGuardadas.push({
      tenantId,
      branchId: datos.branchId,
      orderId,
      total: Math.round(datos.total * 100),
      pagado,
      createdAt: datos.fecha,
      cancelled: datos.cancelada ?? false,
    });
    return orderId;
  }

  async nombreDelLaboratorio(tenantId: number) {
    return this.laboratorios.get(tenantId) ?? null;
  }

  async sucursales(tenantId: number) {
    return this.sucursalesGuardadas.filter((item) => item.tenantId === tenantId).map(({ id, name }) => ({ id, name }));
  }

  async pagos(tenantId: number, inicio: Date, fin: Date, branchId?: number, method?: MetodoDePago) {
    return this.pagosGuardados
      .filter(
        (pago) =>
          pago.tenantId === tenantId &&
          !pago.cancelled &&
          pago.createdAt >= inicio &&
          pago.createdAt < fin &&
          (branchId === undefined || pago.branchId === branchId) &&
          (method === undefined || pago.method === method),
      )
      .map(({ orderId, method: metodo, amount, createdAt }) => ({ orderId, method: metodo, amount, createdAt }));
  }

  async ordenes(tenantId: number, inicio: Date, fin: Date, branchId?: number) {
    return this.ordenesGuardadas
      .filter(
        (orden) =>
          orden.tenantId === tenantId &&
          !orden.cancelled &&
          orden.createdAt >= inicio &&
          orden.createdAt < fin &&
          (branchId === undefined || orden.branchId === branchId),
      )
      .map(({ orderId, total, pagado }) => ({ orderId, total, pagado }));
  }
}

/** Dos sucursales con ventas en 2025 y 2026, un pago cancelado y una orden con saldo. */
export function escenarioDeVentas() {
  const repositorio = new FakeReportesFinancierosRepository();
  repositorio.laboratorios.set(1, 'Laboratorio Santa Lucía');
  repositorio.sucursalesGuardadas.push({ tenantId: 1, id: 10, name: 'Clínica Central' }, { tenantId: 1, id: 20, name: 'Clínica Norte' });

  repositorio.agregarOrden({ branchId: 10, fecha: new Date(2026, 0, 5, 9), total: 500, pagos: [{ method: 'cash', amount: 500 }] });
  repositorio.agregarOrden({
    branchId: 10,
    fecha: new Date(2026, 0, 20, 11),
    total: 1000,
    pagos: [
      { method: 'cash', amount: 300 },
      { method: 'card', amount: 700 },
    ],
  });
  repositorio.agregarOrden({
    branchId: 20,
    fecha: new Date(2026, 1, 3, 10),
    total: 400,
    pagos: [
      { method: 'transfer', amount: 250 },
      { method: 'cash', amount: 400, cancelado: true },
    ],
  });
  repositorio.agregarOrden({ branchId: 20, fecha: new Date(2026, 1, 10), total: 900, cancelada: true });
  repositorio.agregarOrden({ branchId: 10, fecha: new Date(2025, 0, 15), total: 800, pagos: [{ method: 'card', amount: 800 }] });
  return repositorio;
}
