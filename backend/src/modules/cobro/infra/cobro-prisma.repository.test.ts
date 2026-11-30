import test from 'node:test';
import assert from 'node:assert/strict';
import { conAuditoria } from '../../auditoria/infra/tx-auditoria.escenarios';
import { CobroPrismaRepository } from './cobro-prisma.repository';

test('HU 5.3 · el pago y su bitácora se guardan en la sucursal de la orden', async () => {
  const pagosCreados: Record<string, unknown>[] = [];
  const logsCreados: Record<string, unknown>[] = [];
  const ordenesActualizadas: Record<string, unknown>[] = [];

  const { tx, escritas } = conAuditoria(
    {
    $queryRaw: async () => [],
    order: {
      findFirst: async () => ({ id: 42, folio: 'SL-000042', branchId: 9, totalAmount: '250.00', paidAmount: '0.00', discountPercent: 0, items: [], payments: [] }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        ordenesActualizadas.push(data);
        return {};
      },
    },
    payment: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        pagosCreados.push(data);
        return {};
      },
    },
    paymentLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        logsCreados.push(data);
        return {};
      },
    },
    },
    [{ id: 1, fullName: 'Laura Méndez', role: 'admin', branchId: 9 }],
    [{ id: 9, name: 'Clínica Norte' }],
  );
  const prisma = { $transaction: async (work: (tx: unknown) => Promise<void>) => work(tx) };
  const repositorio = new CobroPrismaRepository(prisma as never);

  await repositorio.registerPayments(3, 42, (orden) => {
    assert.equal(orden.branchId, 9);
    return {
      userName: 'Laura Méndez',
      order: {
        discountPercent: 0,
        discountReason: null,
        discountAuthorizedBy: null,
        totalAmount: '250.00',
        paidAmount: '100.00',
        invoice: null,
      },
      payments: [{ method: 'cash', amount: '100.00', reference: null, createdBy: 'Laura Méndez' }],
      logs: [{ action: 'Registró pago', detail: 'Efectivo · $100.00' }],
    };
  }, { usuarioId: null, nombre: 'Laura Méndez', rol: 'admin', sucursalId: null });

  assert.equal(ordenesActualizadas.length, 1);
  assert.equal(pagosCreados.length, 1);
  assert.equal(pagosCreados[0].tenantId, 3);
  assert.equal(pagosCreados[0].orderId, 42);
  assert.equal(pagosCreados[0].branchId, 9);
  assert.equal(pagosCreados[0].method, 'cash');
  assert.equal(logsCreados.length, 1);
  assert.equal(logsCreados[0].tenantId, 3);
  assert.equal(logsCreados[0].orderId, 42);
  assert.equal(logsCreados[0].userName, 'Laura Méndez');

  // HU 7.4 CA1: el cobro queda en la bitácora con usuario, sucursal y qué cambió.
  assert.equal(escritas.length, 1);
  const auditoria = escritas[0].data;
  assert.equal(auditoria.tenantId, 3);
  assert.equal(auditoria.userId, 1);
  assert.equal(auditoria.userName, 'Laura Méndez');
  assert.equal(auditoria.branchName, 'Clínica Norte');
  assert.equal(auditoria.module, 'cobro');
  assert.equal(auditoria.action, 'Registró cobro');
  assert.equal(auditoria.folio, 'SL-000042');
  assert.ok(auditoria.occurredAt instanceof Date);
  assert.equal(JSON.parse(String(auditoria.before)).pagado, '0.00');
  assert.equal(JSON.parse(String(auditoria.after)).pagado, '100.00');
});
