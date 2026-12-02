import { LaboratorioNoEncontradoError, SucursalNoEncontradaError } from './reportes-financieros.errors';
import type { ReportesFinancierosRepository } from './reportes-financieros.repository';
import {
  aPesos,
  ETIQUETA_METODO,
  fechaClave,
  inicioDePeriodo,
  mismoRangoAnioAnterior,
  periodosVacios,
  porcentaje,
  rangoDeConsulta,
} from './reportes-financieros.rules';
import { METODOS_DE_PAGO } from './reportes-financieros.types';
import type { ConsultaFinanciera, FilaPorMetodo, PagoRegistrado, ReporteFinanciero } from './reportes-financieros.types';

function sumar(pagos: PagoRegistrado[]): number {
  let total = 0;
  for (const pago of pagos) total += pago.amount;
  return total;
}

function ordenesDistintas(pagos: PagoRegistrado[]): number {
  return new Set(pagos.map((pago) => pago.orderId)).size;
}

/**
 * HU 9.1 · Reportes financieros y de ventas.
 * Los ingresos se cuentan por la fecha del pago (flujo de dinero real) y nunca
 * incluyen pagos cancelados. Todo se calcula en centavos y se entrega en pesos.
 */
export class ReportesFinancierosService {
  constructor(private readonly repositorio: ReportesFinancierosRepository) {}

  async generar(consulta: ConsultaFinanciera, ahora: Date): Promise<ReporteFinanciero> {
    const { inicio, fin } = rangoDeConsulta(consulta.from, consulta.to, consulta.granularity);

    const [laboratorio, sucursales] = await Promise.all([
      this.repositorio.nombreDelLaboratorio(consulta.tenantId),
      this.repositorio.sucursales(consulta.tenantId),
    ]);
    if (laboratorio === null) throw new LaboratorioNoEncontradoError();

    let nombreSucursal = 'Todas las sucursales';
    if (consulta.branchId !== undefined) {
      const sucursal = sucursales.find((item) => item.id === consulta.branchId);
      if (!sucursal) throw new SucursalNoEncontradaError();
      nombreSucursal = sucursal.name;
    }

    const anterior = mismoRangoAnioAnterior(inicio, fin);
    const [pagos, pagosAnteriores, ordenes] = await Promise.all([
      this.repositorio.pagos(consulta.tenantId, inicio, fin, consulta.branchId, consulta.method),
      this.repositorio.pagos(consulta.tenantId, anterior.inicio, anterior.fin, consulta.branchId, consulta.method),
      this.repositorio.ordenes(consulta.tenantId, inicio, fin, consulta.branchId),
    ]);

    const ingresos = sumar(pagos);
    const ordenesPagadas = ordenesDistintas(pagos);
    const ingresosAnioAnterior = sumar(pagosAnteriores);

    let saldoPorCobrar = 0;
    let ordenesConSaldo = 0;
    for (const orden of ordenes) {
      const saldo = orden.total - orden.pagado;
      if (saldo > 0) {
        saldoPorCobrar += saldo;
        ordenesConSaldo += 1;
      }
    }

    const serie = periodosVacios(inicio, fin, consulta.granularity);
    const porClave = new Map(serie.map((punto) => [punto.clave, punto]));
    for (const pago of pagos) {
      const punto = porClave.get(fechaClave(inicioDePeriodo(pago.createdAt, consulta.granularity)));
      if (punto) punto.ingresos += pago.amount;
    }

    const metodos: FilaPorMetodo[] = [];
    for (const metodo of METODOS_DE_PAGO) {
      if (consulta.method !== undefined && consulta.method !== metodo) continue;
      const delMetodo = pagos.filter((pago) => pago.method === metodo);
      const monto = sumar(delMetodo);
      metodos.push({
        method: metodo,
        etiqueta: ETIQUETA_METODO[metodo],
        ordenes: ordenesDistintas(delMetodo),
        ingresos: aPesos(monto),
        porcentaje: porcentaje(monto, ingresos),
      });
    }

    let variacion: number | null = null;
    if (ingresosAnioAnterior > 0) {
      variacion = Math.round(((ingresos - ingresosAnioAnterior) / ingresosAnioAnterior) * 1000) / 10;
    }

    return {
      laboratorio,
      generadoEn: ahora.toISOString(),
      filtros: {
        branchId: consulta.branchId ?? null,
        sucursal: nombreSucursal,
        from: consulta.from,
        to: consulta.to,
        method: consulta.method ?? null,
        metodo: consulta.method ? ETIQUETA_METODO[consulta.method] : 'Todos',
        granularity: consulta.granularity,
      },
      resumen: {
        ingresos: aPesos(ingresos),
        ordenes: ordenesPagadas,
        ticketPromedio: ordenesPagadas > 0 ? aPesos(ingresos / ordenesPagadas) : 0,
        saldoPorCobrar: aPesos(saldoPorCobrar),
        ordenesConSaldo,
        ingresosAnioAnterior: aPesos(ingresosAnioAnterior),
        variacion,
      },
      serie: serie.map((punto) => ({ ...punto, ingresos: aPesos(punto.ingresos) })),
      metodos,
      total: { ordenes: ordenesPagadas, ingresos: aPesos(ingresos), porcentaje: ingresos > 0 ? 100 : 0 },
      sucursales,
    };
  }
}
