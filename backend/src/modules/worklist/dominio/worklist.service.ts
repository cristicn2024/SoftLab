import type { ActorAuditoria } from '../../auditoria/dominio/auditoria.types';
import {
  CriticalValueError,
  EmptyCaptureError,
  InvalidReasonError,
  InvalidResultError,
  OrderNotFoundError,
  ParameterNotPendingError,
  ResultNotFoundError,
  UnchangedResultError,
} from './worklist.errors';
import type { WorklistRepository } from './worklist.repository';
import {
  buildFolio,
  buildRule,
  calculateAge,
  describePrevious,
  describeRange,
  interpretValue,
  pickRange,
  prepareValue,
} from './worklist.rules';
import type {
  CapturedResult,
  CriticalNotificationSave,
  ItemRecord,
  OrderRecord,
  ParameterRecord,
  PendingParameter,
  RangeRule,
  ResultEntry,
  ResultUpdateInput,
  SaveEntry,
  SavedResult,
  UpdatedResult,
  Worklist,
  WorklistOrder,
} from './worklist.types';

type Snapshot = { display?: string | null; unit?: string | null; rule?: RangeRule | null };

function readSnapshot(text: string | null): Snapshot | null {
  if (!text) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed !== null && typeof parsed === 'object') return parsed as Snapshot;
  } catch {
    // Snapshot ilegible: se usa el rango vigente del parámetro.
  }
  return null;
}

/** HU 7.4: resultados ya guardados, con la regla con la que se capturaron para poder corregirlos. */
function buildCaptured(item: ItemRecord, gender: string, ageYears: number): CapturedResult[] {
  const captured: CapturedResult[] = [];
  for (const result of item.results ?? []) {
    let parameter: ParameterRecord | null = null;
    for (const candidate of item.parameters) {
      if (candidate.id === result.parameterId) parameter = candidate;
    }
    if (parameter === null) continue;

    const range = pickRange(parameter.ranges, gender, ageYears);
    const snapshot = readSnapshot(result.referenceSnapshot);
    let rule = buildRule(range, parameter.qualitativeExpected);
    if (snapshot !== null && snapshot.rule !== undefined) rule = snapshot.rule;

    captured.push({
      resultId: result.id,
      orderItemId: item.id,
      parameterId: parameter.id,
      testName: item.testName,
      parameterName: parameter.name,
      unit: snapshot?.unit ?? range?.unit ?? parameter.unit,
      value: result.value ?? '',
      flag: result.flag,
      rangeText: snapshot?.display ?? describeRange(range, parameter.qualitativeExpected),
      rule,
      capturedAt: result.createdAt,
    });
  }
  return captured;
}

function hasResult(capturedParameterIds: number[], parameterId: number): boolean {
  return capturedParameterIds.includes(parameterId);
}

function buildOrder(record: OrderRecord, today: Date): WorklistOrder {
  const ageYears = calculateAge(record.patient.birthDate, record.processedAt ?? today);
  const pending: PendingParameter[] = [];
  const captured: CapturedResult[] = [];
  let capturedCount = 0;

  for (const item of record.items) {
    capturedCount = capturedCount + item.capturedParameterIds.length;
    captured.push(...buildCaptured(item, record.patient.gender, ageYears));
    if (item.externalLab !== null) {
      continue;
    }

    for (const parameter of item.parameters) {
      if (hasResult(item.capturedParameterIds, parameter.id)) {
        continue;
      }

      const range = pickRange(parameter.ranges, record.patient.gender, ageYears);
      pending.push({
        orderItemId: item.id,
        parameterId: parameter.id,
        testName: item.testName,
        parameterName: parameter.name,
        unit: range?.unit ?? parameter.unit,
        reference: range,
        rangeText: describeRange(range, parameter.qualitativeExpected),
        previous: describePrevious(parameter.previousValue, parameter.previousDate),
        rule: buildRule(range, parameter.qualitativeExpected),
      });
    }
  }

  const samples: WorklistOrder['samples'] = [];
  let receivedAt: Date | null = null;
  for (const sample of record.samples) {
    samples.push({
      id: sample.id,
      barcode: sample.barcode,
      description: sample.description,
      equipment: sample.equipment,
      capturedByName: sample.capturedByName,
    });
    if (sample.receivedAt !== null && (receivedAt === null || sample.receivedAt < receivedAt)) {
      receivedAt = sample.receivedAt;
    }
  }

  return {
    referenceContext: record.referenceContext,
    orderId: record.id,
    folio: buildFolio(record.folio, record.id),
    receivedAt,
    capturedCount,
    samples,
    patient: {
      id: record.patient.id,
      fullName: `${record.patient.firstName} ${record.patient.lastName}`,
      patientCode: record.patient.patientCode,
      gender: record.patient.gender,
      ageYears,
    },
    pending,
    captured,
  };
}

function findPending(pending: PendingParameter[], entry: ResultEntry): PendingParameter | null {
  for (const parameter of pending) {
    if (parameter.orderItemId === entry.orderItemId && parameter.parameterId === entry.parameterId) {
      return parameter;
    }
  }
  return null;
}

const RECIPIENTS: readonly string[] = ['doctor', 'patient'];
const CONTACT_METHODS: readonly string[] = ['phone', 'email', 'whatsapp', 'in_person'];

function readNotification(entry: ResultEntry, now: Date): CriticalNotificationSave | null {
  const notification = entry.notification;
  if (!notification) return null;
  const name = typeof notification.recipientName === 'string' ? notification.recipientName.trim() : '';
  if (!name || name.length > 150) return null;
  if (!RECIPIENTS.includes(notification.recipient) || !CONTACT_METHODS.includes(notification.contactMethod)) return null;

  let notifiedAt = now;
  if (notification.notifiedAt !== undefined) {
    notifiedAt = new Date(notification.notifiedAt);
    if (Number.isNaN(notifiedAt.getTime())) return null;
  }
  return { recipient: notification.recipient, recipientName: name, contactMethod: notification.contactMethod, notifiedAt };
}

function isRepeated(entries: ResultEntry[], index: number): boolean {
  const current = entries[index];
  for (let before = 0; before < index; before++) {
    if (entries[before].orderItemId === current.orderItemId && entries[before].parameterId === current.parameterId) {
      return true;
    }
  }
  return false;
}

export class WorklistService {
  constructor(private readonly repository: WorklistRepository) {}

  async getWorklist(tenantId: number, today: Date = new Date(), branchId?: number): Promise<Worklist> {
    const records = await this.repository.findReadyOrders(tenantId, branchId);
    const worklist: Worklist = { totalPending: 0, withoutRange: 0, orders: [] };

    for (const record of records) {
      const order = buildOrder(record, today);
      if (order.pending.length === 0) {
        continue;
      }

      for (const parameter of order.pending) {
        worklist.totalPending = worklist.totalPending + 1;
        if (parameter.rule === null) {
          worklist.withoutRange = worklist.withoutRange + 1;
        }
      }
      worklist.orders.push(order);
    }

    return worklist;
  }

  async getOrder(tenantId: number, orderId: number, today: Date = new Date()): Promise<WorklistOrder> {
    const record = await this.repository.findReadyOrder(tenantId, orderId);
    if (record === null) {
      throw new OrderNotFoundError(orderId);
    }
    return buildOrder(record, today);
  }

  async saveOrderResults(
    tenantId: number,
    orderId: number,
    entries: ResultEntry[],
    today: Date = new Date(),
    userId: number | null = null,
    actor?: ActorAuditoria,
  ): Promise<SavedResult[]> {
    if (entries.length === 0) {
      throw new EmptyCaptureError();
    }

    const order = await this.getOrder(tenantId, orderId, today);
    const toSave: SaveEntry[] = [];

    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      const parameter = findPending(order.pending, entry);
      if (parameter === null) {
        throw new ParameterNotPendingError(entry.parameterId);
      }
      if (isRepeated(entries, index)) {
        throw new InvalidResultError(parameter.parameterName, 'viene repetido en la captura.');
      }

      const prepared = prepareValue(entry.value, parameter.rule);
      if (!prepared.ok) {
        throw new InvalidResultError(parameter.parameterName, prepared.message);
      }

      const flag = interpretValue(prepared.value, parameter.rule);
      let notification: CriticalNotificationSave | undefined;
      if (flag === 'HH' || flag === 'LL') {
        // HU 6.2 CA5: un valor crítico solo se guarda con a quién, cuándo y por qué medio se notificó.
        const read = readNotification(entry, today);
        if (read === null) throw new CriticalValueError(parameter.parameterName, flag);
        notification = read;
      }

      toSave.push({
        orderItemId: parameter.orderItemId,
        parameterId: parameter.parameterId,
        value: prepared.value,
        flag,
        notification,
        testName: parameter.testName,
        parameterName: parameter.parameterName,
        referenceSnapshot: JSON.stringify({ display: parameter.rangeText, unit: parameter.unit, rule: parameter.rule, reference: parameter.reference, processedAt: order.referenceContext?.processedAt?.toISOString() ?? today.toISOString(), condition: order.referenceContext?.condition ?? '', weeks: order.referenceContext?.weeks ?? null }),
      });
    }

    await this.repository.saveResults(tenantId, toSave, userId, actor);

    const saved: SavedResult[] = [];
    for (const entry of toSave) {
      saved.push({ orderItemId: entry.orderItemId, parameterId: entry.parameterId, value: entry.value, flag: entry.flag });
    }
    return saved;
  }

  /**
   * HU 7.4 CA3 · Corrige un resultado ya guardado. Se valida igual que en la captura y el repositorio
   * registra en la bitácora, sin pedir nada extra al usuario, quién, cuándo, desde dónde, el valor
   * anterior y el nuevo.
   */
  async updateResult(
    tenantId: number,
    orderId: number,
    resultId: number,
    input: ResultUpdateInput,
    today: Date = new Date(),
    actor?: ActorAuditoria,
  ): Promise<UpdatedResult> {
    const order = await this.getOrder(tenantId, orderId, today);
    let current: CapturedResult | null = null;
    for (const result of order.captured) {
      if (result.resultId === resultId) current = result;
    }
    if (current === null) throw new ResultNotFoundError(resultId);

    const prepared = prepareValue(input.value, current.rule);
    if (!prepared.ok) throw new InvalidResultError(current.parameterName, prepared.message);
    if (prepared.value === current.value) throw new UnchangedResultError(current.parameterName);

    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (reason.length > 255) throw new InvalidReasonError();

    const flag = interpretValue(prepared.value, current.rule);
    let notification: CriticalNotificationSave | undefined;
    if (flag === 'HH' || flag === 'LL') {
      const read = readNotification({ orderItemId: current.orderItemId, parameterId: current.parameterId, value: input.value, notification: input.notification }, today);
      if (read === null) throw new CriticalValueError(current.parameterName, flag);
      notification = read;
    }

    await this.repository.updateResult(
      tenantId,
      orderId,
      {
        resultId,
        expectedValue: current.value,
        value: prepared.value,
        flag,
        notification,
        reason: reason === '' ? null : reason,
        testName: current.testName,
        parameterName: current.parameterName,
      },
      actor,
    );
    return { resultId, value: prepared.value, flag };
  }
}
