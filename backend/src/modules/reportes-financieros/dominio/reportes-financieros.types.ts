export const METODOS_DE_PAGO = ['cash', 'card', 'transfer'] as const;
export type MetodoDePago = (typeof METODOS_DE_PAGO)[number];

export const AGRUPACIONES = ['daily', 'weekly', 'monthly', 'annual'] as const;
export type Agrupacion = (typeof AGRUPACIONES)[number];

export interface ConsultaFinanciera {
  tenantId: number;
  /** undefined = todas las sucursales */
  branchId?: number;
  /** YYYY-MM-DD, inclusivo */
  from: string;
  /** YYYY-MM-DD, inclusivo */
  to: string;
  method?: MetodoDePago;
  granularity: Agrupacion;
}

/** Un pago vigente (no cancelado). amount en centavos. */
export interface PagoRegistrado {
  orderId: number;
  method: MetodoDePago;
  amount: number;
  createdAt: Date;
}

/** Orden no cancelada con lo que ya se le pagó; montos en centavos. */
export interface OrdenConSaldo {
  orderId: number;
  total: number;
  pagado: number;
}

export interface SucursalDeReporte {
  id: number;
  name: string;
}

export interface PuntoDeSerie {
  clave: string;
  etiqueta: string;
  ingresos: number;
}

export interface FilaPorMetodo {
  method: MetodoDePago;
  etiqueta: string;
  ordenes: number;
  ingresos: number;
  porcentaje: number;
}

export interface ReporteFinanciero {
  laboratorio: string;
  generadoEn: string;
  filtros: {
    branchId: number | null;
    sucursal: string;
    from: string;
    to: string;
    method: MetodoDePago | null;
    metodo: string;
    granularity: Agrupacion;
  };
  resumen: {
    ingresos: number;
    ordenes: number;
    ticketPromedio: number;
    saldoPorCobrar: number;
    ordenesConSaldo: number;
    ingresosAnioAnterior: number;
    /** % contra el mismo periodo del año anterior; null si ese año no hubo ingresos */
    variacion: number | null;
  };
  serie: PuntoDeSerie[];
  metodos: FilaPorMetodo[];
  total: { ordenes: number; ingresos: number; porcentaje: number };
  sucursales: SucursalDeReporte[];
}
