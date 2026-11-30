import type { ActorAuditoria } from '../../auditoria/dominio/auditoria.types';
import type { WorklistRepository } from './worklist.repository';
import type { OrderRecord, ParameterRecord, RangeRecord, ResultChange, SaveEntry } from './worklist.types';

export function adultRange(gender: string, low: number, high: number): RangeRecord {
  return {
    gender,
    minAgeYears: 18,
    maxAgeYears: 120,
    low,
    high,
    lowInclusive: true,
    highInclusive: true,
    criticalLow: 40,
    criticalHigh: 500,
    criticalLowInclusive: false,
    criticalHighInclusive: false,
    display: `${low} – ${high}`,
  };
}

export function glucose(id: number): ParameterRecord {
  return {
    id,
    name: 'Glucosa en ayuno',
    unit: 'mg/dL',
    qualitativeExpected: null,
    previousValue: '98',
    previousDate: '10 oct',
    ranges: [adultRange('F', 70, 99), adultRange('M', 70, 99)],
  };
}

export function order(id: number, gender: string, birthDate: Date): OrderRecord {
  return {
    id,
    folio: `SL-${id}`,
    patient: { id: id * 10, firstName: 'Paciente', lastName: `Orden ${id}`, patientCode: `P-${id}`, gender, birthDate },
    samples: [
      {
        id: id * 100,
        barcode: `BC-${id}`,
        description: 'Suero · tubo amarillo',
        equipment: 'AQ-2',
        capturedByName: 'Andrea Ruiz',
        receivedAt: new Date(2026, 10, 3, 9, 58),
      },
    ],
    items: [
      {
        id: id * 1000,
        testName: 'Glucosa en ayuno',
        externalLab: null,
        parameters: [glucose(7)],
        capturedParameterIds: [],
      },
    ],
  };
}

export class FakeRepository implements WorklistRepository {
  readonly saves: { tenantId: number; entries: SaveEntry[]; userId: number | null; actor?: ActorAuditoria }[] = [];
  readonly updates: { tenantId: number; orderId: number; change: ResultChange; actor?: ActorAuditoria }[] = [];
  private readonly byTenant = new Map<number, OrderRecord[]>();

  add(tenantId: number, record: OrderRecord) {
    const list = this.byTenant.get(tenantId) ?? [];
    list.push(record);
    this.byTenant.set(tenantId, list);
  }

  async findReadyOrders(tenantId: number): Promise<OrderRecord[]> {
    return this.byTenant.get(tenantId) ?? [];
  }

  async findReadyOrder(tenantId: number, orderId: number): Promise<OrderRecord | null> {
    for (const record of this.byTenant.get(tenantId) ?? []) {
      if (record.id === orderId) {
        return record;
      }
    }
    return null;
  }

  async saveResults(tenantId: number, entries: SaveEntry[], userId: number | null = null, actor?: ActorAuditoria): Promise<void> {
    this.saves.push({ tenantId, entries, userId, actor });
  }

  async updateResult(tenantId: number, orderId: number, change: ResultChange, actor?: ActorAuditoria): Promise<void> {
    this.updates.push({ tenantId, orderId, change, actor });
    const record = await this.findReadyOrder(tenantId, orderId);
    for (const item of record?.items ?? []) {
      for (const result of item.results ?? []) {
        if (result.id === change.resultId) {
          result.value = change.value;
          result.flag = change.flag;
        }
      }
    }
  }
}

/** HU 7.4: orden con la glucosa ya capturada (resultado 501) para probar modificaciones. */
export function capturedOrder(id: number, value: string): OrderRecord {
  const record = order(id, 'F', new Date(1980, 0, 1));
  record.items[0].capturedParameterIds = [7];
  record.items[0].results = [
    { id: 501, parameterId: 7, value, flag: 'Normal', referenceSnapshot: null, createdAt: new Date(2026, 10, 3, 10, 5) },
  ];
  return record;
}
