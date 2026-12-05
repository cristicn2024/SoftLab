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

function ordenParaCobro(extra: Record<string, unknown>) {
  return {
    id: 23, folio: 'ORD-20261205-0012', status: 'pending', doctorName: null, doctor: null,
    patient: { id: 1, firstName: 'María', lastName: 'López García', birthDate: new Date(1988, 2, 12), gender: 'F' },
    branch: { id: 1, name: 'Clínica Central' },
    items: [], payments: [], paymentLogs: [],
    discountPercent: 0, discountReason: null, discountAuthorizedBy: null,
    invoiceRfc: null, invoiceName: null, invoiceZip: null, invoiceUse: null, resultsDeliveredAt: null,
    ...extra,
  };
}

function repositorioCon(orden: Record<string, unknown>) {
  const consultas: Record<string, unknown>[] = [];
  const prisma = { order: { findFirst: async (args: Record<string, unknown>) => { consultas.push(args); return orden; } } };
  return { repositorio: new CobroPrismaRepository(prisma as never), consultas };
}

test('el cobro muestra el médico elegido al capturar la orden (doctorId), no "Particular"', async () => {
  const { repositorio, consultas } = repositorioCon(ordenParaCobro({ doctor: { name: 'Dra. Patricia Ruiz' } }));

  const orden = await repositorio.findBillingOrder(1, 23);

  assert.equal(orden?.doctorName, 'Dra. Patricia Ruiz');
  assert.deepEqual((consultas[0].include as Record<string, unknown>).doctor, { select: { name: true } });
});

test('el cobro conserva el médico capturado como texto cuando la orden no tiene doctorId', async () => {
  const { repositorio } = repositorioCon(ordenParaCobro({ doctorName: 'Dr. Externo Sin Catálogo' }));
  assert.equal((await repositorio.findBillingOrder(1, 23))?.doctorName, 'Dr. Externo Sin Catálogo');
});

test('el cobro deja la orden sin médico (Particular) cuando no hay ninguno', async () => {
  const { repositorio } = repositorioCon(ordenParaCobro({}));
  assert.equal((await repositorio.findBillingOrder(1, 23))?.doctorName, null);
});
