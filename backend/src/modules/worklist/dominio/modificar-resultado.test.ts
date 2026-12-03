// HU 7.4 CA3 · Modificación posterior de un resultado ya guardado.
import assert from 'node:assert/strict';
import test from 'node:test';
import { capturedOrder, FakeRepository } from './worklist.escenarios';
import {
  CriticalValueError,
  InvalidReasonError,
  InvalidResultError,
  ResultNotFoundError,
  UnchangedResultError,
} from './worklist.errors';
import { WorklistService } from './worklist.service';

const TODAY = new Date(2026, 10, 25, 12, 0);
const ANDREA = { usuarioId: 4, nombre: 'Andrea Ruiz', rol: 'chemist', sucursalId: 2 };

function setup(value = '95') {
  const repository = new FakeRepository();
  repository.add(1, capturedOrder(1, value));
  return { repository, service: new WorklistService(repository) };
}

test('HU 7.4 · la orden muestra los resultados ya guardados con su rango y regla', async () => {
  const { service } = setup();
  const order = await service.getOrder(1, 1, TODAY);
  assert.equal(order.pending.length, 0);
  assert.equal(order.captured.length, 1);
  const result = order.captured[0];
  assert.equal(result.resultId, 501);
  assert.equal(result.parameterName, 'Glucosa en ayuno');
  assert.equal(result.value, '95');
  assert.equal(result.rangeText, '70 – 99');
  assert.equal(result.rule?.high, 99);
});

test('HU 7.4 CA3 · corrige el resultado y manda al repositorio el valor original, el nuevo y quién lo cambió', async () => {
  const { service, repository } = setup();
  const updated = await service.updateResult(1, 1, 501, { value: ' 130 ', reason: '  Error de transcripción ' }, TODAY, ANDREA);

  assert.deepEqual(updated, { resultId: 501, value: '130', flag: 'H' });
  assert.equal(repository.updates.length, 1);
  const { tenantId, orderId, change, actor } = repository.updates[0];
  assert.equal(tenantId, 1);
  assert.equal(orderId, 1);
  assert.equal(change.expectedValue, '95');
  assert.equal(change.value, '130');
  assert.equal(change.flag, 'H');
  assert.equal(change.reason, 'Error de transcripción');
  assert.equal(change.parameterName, 'Glucosa en ayuno');
  assert.deepEqual(actor, ANDREA);
});

test('HU 7.4 CA3 · el cambio es silencioso: el motivo es opcional', async () => {
  const { service, repository } = setup();
  await service.updateResult(1, 1, 501, { value: '97' }, TODAY, ANDREA);
  assert.equal(repository.updates[0].change.reason, null);
  assert.equal(repository.updates[0].change.flag, 'Normal');
});

test('HU 7.4 · no registra un cambio si el valor es el mismo', async () => {
  const { service, repository } = setup();
  await assert.rejects(service.updateResult(1, 1, 501, { value: '95' }, TODAY, ANDREA), UnchangedResultError);
  assert.equal(repository.updates.length, 0);
});

test('HU 7.4 · valida el nuevo valor igual que en la captura', async () => {
  const { service, repository } = setup();
  await assert.rejects(service.updateResult(1, 1, 501, { value: 'alto' }, TODAY, ANDREA), InvalidResultError);
  await assert.rejects(service.updateResult(1, 1, 501, { value: '   ' }, TODAY, ANDREA), InvalidResultError);
  await assert.rejects(service.updateResult(1, 1, 501, { value: '100', reason: 'x'.repeat(256) }, TODAY, ANDREA), InvalidReasonError);
  assert.equal(repository.updates.length, 0);
});

test('HU 7.4 · un valor crítico corregido también exige la notificación (HU 6.2)', async () => {
  const { service, repository } = setup();
  await assert.rejects(service.updateResult(1, 1, 501, { value: '600' }, TODAY, ANDREA), CriticalValueError);
  await service.updateResult(
    1,
    1,
    501,
    { value: '600', notification: { recipient: 'doctor', recipientName: 'Dra. Pérez', contactMethod: 'phone' } },
    TODAY,
    ANDREA,
  );
  assert.equal(repository.updates[0].change.flag, 'HH');
  assert.equal(repository.updates[0].change.notification?.recipientName, 'Dra. Pérez');
});

test('HU 7.4 · no deja modificar un resultado de otra orden u otro laboratorio', async () => {
  const { service, repository } = setup();
  await assert.rejects(service.updateResult(1, 1, 999, { value: '100' }, TODAY, ANDREA), ResultNotFoundError);
  await assert.rejects(service.updateResult(2, 1, 501, { value: '100' }, TODAY, ANDREA));
  assert.equal(repository.updates.length, 0);
});
