// HU 7.4 · La bitácora se escribe en la misma transacción que la captura o la modificación.
import assert from 'node:assert/strict';
import test from 'node:test';
import { conAuditoria } from '../../auditoria/infra/tx-auditoria.escenarios';
import { ResultChangedError, ResultLockedError } from '../dominio/worklist.errors';
import type { ResultChange } from '../dominio/worklist.types';
import { WorklistPrismaRepository } from './worklist-prisma.repository';

const ANDREA = { usuarioId: 4, nombre: 'Andrea Ruiz', rol: 'chemist', sucursalId: null };
const USUARIOS = [{ id: 4, fullName: 'Andrea Ruiz', role: 'chemist', branchId: 2 }];
const SUCURSALES = [{ id: 2, name: 'Clínica Norte' }, { id: 1, name: 'Clínica Central' }];

test('la lista consulta las órdenes más nuevas primero y desempata por id descendente', async () => {
  let orderBy: unknown;
  const repository = new WorklistPrismaRepository({
    order: {
      findMany: async (query: { orderBy: unknown }) => {
        orderBy = query.orderBy;
        return [];
      },
    },
  } as never);
  await repository.findReadyOrders(1, 2);
  assert.deepEqual(orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
});

const CAMBIO: ResultChange = {
  resultId: 501,
  expectedValue: '95',
  value: '130',
  flag: 'H',
  reason: 'Error de transcripción',
  testName: 'Glucosa en ayuno',
  parameterName: 'Glucosa',
};

function escenario(opciones: { valorActual?: string; emitido?: boolean } = {}) {
  const actualizados: Record<string, unknown>[] = [];
  const { tx, escritas } = conAuditoria(
    {
      $queryRaw: async () => [],
      order: {
        findFirst: async () => ({ id: 1, folio: 'SL-000001', branchId: 1, resultsDeliveredAt: null }),
      },
      orderReport: { count: async () => (opciones.emitido ? 1 : 0) },
      testResult: {
        findFirst: async () => ({ id: 501, resultValue: opciones.valorActual ?? '95', flag: 'Normal' }),
        update: async ({ data }: { data: Record<string, unknown> }) => {
          actualizados.push(data);
          return data;
        },
      },
      criticalNotification: { create: async () => ({}) },
    },
    USUARIOS,
    SUCURSALES,
  );
  const prisma = { $transaction: async (work: (t: unknown) => Promise<void>) => work(tx) };
  return { repositorio: new WorklistPrismaRepository(prisma as never), actualizados, escritas };
}

test('HU 7.4 CA3 · registra quién, cuándo, desde qué sucursal, el valor original y el nuevo', async () => {
  const { repositorio, actualizados, escritas } = escenario();
  const antes = Date.now();
  await repositorio.updateResult(1, 1, CAMBIO, ANDREA);

  assert.deepEqual(actualizados, [{ resultValue: '130', flag: 'H', isAlert: true }]);
  assert.equal(escritas.length, 1);
  const auditoria = escritas[0].data;
  assert.equal(auditoria.userId, 4);
  assert.equal(auditoria.userName, 'Andrea Ruiz');
  assert.equal(auditoria.branchName, 'Clínica Norte');
  assert.equal(auditoria.module, 'resultados');
  assert.equal(auditoria.action, 'Modificó resultado');
  assert.equal(auditoria.entityId, 501);
  assert.equal(auditoria.folio, 'SL-000001');
  assert.ok((auditoria.occurredAt as Date).getTime() >= antes);
  assert.equal(JSON.parse(String(auditoria.before)).valor, '95');
  assert.equal(JSON.parse(String(auditoria.after)).valor, '130');
  assert.match(String(auditoria.summary), /95 → 130 · Motivo: Error de transcripción/);
});

test('HU 7.4 · si alguien más cambió el resultado no sobrescribe ni registra nada', async () => {
  const { repositorio, actualizados, escritas } = escenario({ valorActual: '101' });
  await assert.rejects(repositorio.updateResult(1, 1, CAMBIO, ANDREA), ResultChangedError);
  assert.equal(actualizados.length, 0);
  assert.equal(escritas.length, 0);
});

test('HU 7.4 · no se modifica un resultado de un informe ya emitido', async () => {
  const { repositorio, actualizados, escritas } = escenario({ emitido: true });
  await assert.rejects(repositorio.updateResult(1, 1, CAMBIO, ANDREA), ResultLockedError);
  assert.equal(actualizados.length, 0);
  assert.equal(escritas.length, 0);
});
