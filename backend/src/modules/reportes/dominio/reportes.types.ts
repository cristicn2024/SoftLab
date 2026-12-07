export type Channel = 'counter' | 'email' | 'portal' | 'print';

export interface Actor {
  tenantId: number;
  name: string;
  isAdmin: boolean;
}

export interface ReleaseOrder {
  id: number;
  status: string;
  discountPercent: number;
  resultsDeliveredAt: Date | null;
  itemPrices: number[];
  payments: { amount: number; cancelled: boolean }[];
  resultsComplete: boolean;
}

export interface ReportItem {
  unit?: string | null;
  flag?: string | null;
  testName: string | null;
  profileName: string | null;
  referenceRange: string | null;
  resultValue: string | null;
  isAlert: boolean;
}

export interface ReportOrder {
  id: number;
  folio: string | null;
  createdAt: Date;
  tenantName: string;
  tenantSubdomain: string;
  patient: { id: number; firstName: string; lastName: string; birthDate: Date; gender: string };
  doctorName: string | null;
  items: ReportItem[];
}

export interface ReportTemplateData {
  id: number;
  primaryColor: string;
  logoUrl: string | null;
  signatureUrl: string | null;
  chemistName: string | null;
  chemistCedula: string | null;
}

export interface ReportPdfData {
  tenantName: string;
  subdomain: string;
  orderId: number;
  folio: string;
  createdAt: Date;
  patient: { fullName: string; ageYears: number; gender: string; patientId: number };
  doctorName: string;
  template: {
    primaryColor: string;
    logoUrl?: string;
    signatureUrl?: string;
    chemistName?: string;
    chemistCedula?: string;
  };
  resultsByArea: {
    areaName: string;
    items: {
      testName: string;
      resultValue: string;
      units: string;
      referenceRange: string;
      flag: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL_HIGH' | 'CRITICAL_LOW';
    }[];
  }[];
  qrToken: string;
}

export type ReleaseResult =
  | { kind: 'released'; buffer: Buffer }
  | { kind: 'blocked'; message: string; balance: string; paymentUrl: string };

export interface VerifiedReport {
  laboratory: string;
  patient: string;
  issuedAt: Date;
}

/** Filtro de la lista de entrega: por omisión, las que aún no se entregan. */
export type DeliveryFilter = 'pendientes' | 'entregadas' | 'todas';

/** Orden de la sucursal tal como la lee el repositorio para la lista de entrega. */
export interface DeliveryOrderRow {
  id: number;
  folio: string | null;
  createdAt: Date;
  patientName: string;
  discountPercent: number;
  itemPrices: number[];
  payments: { amount: number; cancelled: boolean }[];
  /** Conceptos de la orden y cuántos tienen todos sus parámetros capturados. */
  totalItems: number;
  validatedItems: number;
  deliveredAt: Date | null;
}

export type DeliveryState = 'entregada' | 'lista' | 'en_proceso';

export interface DeliveryOrderSummary {
  id: number;
  folio: string | null;
  createdAt: Date;
  patientName: string;
  totalItems: number;
  validatedItems: number;
  /** Saldo pendiente en pesos ("0.00" si está pagada). */
  balance: string;
  deliveredAt: Date | null;
  state: DeliveryState;
}
