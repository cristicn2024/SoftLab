import type { MetodoDePago, OrdenConSaldo, PagoRegistrado, SucursalDeReporte } from './reportes-financieros.types';

export interface ReportesFinancierosRepository {
  nombreDelLaboratorio(tenantId: number): Promise<string | null>;
  sucursales(tenantId: number): Promise<SucursalDeReporte[]>;
  /** Pagos no cancelados con fecha en [inicio, fin). */
  pagos(tenantId: number, inicio: Date, fin: Date, branchId?: number, method?: MetodoDePago): Promise<PagoRegistrado[]>;
  /** Órdenes no canceladas creadas en [inicio, fin) con lo que llevan pagado. */
  ordenes(tenantId: number, inicio: Date, fin: Date, branchId?: number): Promise<OrdenConSaldo[]>;
}
