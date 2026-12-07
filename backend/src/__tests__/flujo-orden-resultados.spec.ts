import 'dotenv/config';
import { PrismaClient, type Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { OrdenesPrismaRepository } from '../modules/ordenes/infra/ordenes-prisma.repository';
import { OrdenesService } from '../modules/ordenes/dominio/ordenes.service';
import { WorklistPrismaRepository } from '../modules/worklist/infra/worklist-prisma.repository';
import { WorklistService } from '../modules/worklist/dominio/worklist.service';
import { ReportesPrismaRepository } from '../modules/reportes/infra/reportes-prisma.repository';
import { ReportesService } from '../modules/reportes/dominio/reportes.service';
import { IncompleteResultsError } from '../modules/reportes/dominio/reportes.errors';
import type { ReportPdfData } from '../modules/reportes/dominio/reportes.types';

const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_QA');

afterAll(() => prisma.$disconnect());

// Todos los datos, incluida la bitácora, se revierten; no borra ni altera datos existentes.
it('crea orden con estudio y perfil, captura todos los parámetros y emite un informe completo e inmutable', async () => {
  let completed = false;
  await expect(prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({ data: { name: 'QA flujo', subdomain: `qa-flujo-${Date.now()}` } });
    const tenantId = tenant.id;
    const branch = await tx.branch.create({ data: { tenantId, name: 'QA' } });
    const patient = await tx.patient.create({
      data: { tenantId, firstName: 'Paciente', lastName: 'QA', birthDate: new Date('1990-01-01'), gender: 'F' },
    });
    const panel = await tx.testCatalog.create({
      data: {
        tenantId, code: 'BH', name: 'Biometría', price: 100, sampleType: 'Sangre',
        parameters: { create: [
          { tenantId, name: 'Hemoglobina', unit: 'g/dL', sortOrder: 1 },
          { tenantId, name: 'Hematocrito', unit: '%', sortOrder: 2 },
          { tenantId, name: 'Leucocitos', unit: '10³/µL', sortOrder: 3 },
        ] },
      },
    });
    const chemistry = await tx.testCatalog.create({
      data: {
        tenantId, code: 'QS', name: 'Química', price: 100, sampleType: 'Sangre',
        parameters: { create: [
          { tenantId, name: 'Glucosa', unit: 'mg/dL', sortOrder: 1 },
          { tenantId, name: 'Colesterol', unit: 'mg/dL', sortOrder: 2 },
        ] },
      },
    });
    const profile = await tx.profileCatalog.create({
      data: { tenantId, code: 'PERFIL', name: 'Perfil QA', price: 150, tests: { create: [{ testId: panel.id }, { testId: chemistry.id }] } },
    });
    await tx.reportTemplate.create({ data: { tenantId, name: 'QA', isDefault: true } });
    const client = Object.assign(Object.create(tx), {
      $transaction: <T>(work: (unit: Prisma.TransactionClient) => Promise<T>) => work(tx),
    }) as PrismaService;
    const orders = new OrdenesService(new OrdenesPrismaRepository(client));
    const capture = new WorklistService(new WorklistPrismaRepository(client));
    const reports = new ReportesPrismaRepository(client);
    const rendered: ReportPdfData[] = [];
    const delivery = new ReportesService(reports, {
      render: async (data) => { rendered.push(data); return Buffer.from(JSON.stringify(data)); },
    });
    const actor = { tenantId, name: 'QA', isAdmin: true };
    const created = await orders.createOrder(tenantId, {
      patientId: patient.id, branchId: branch.id, totalAmount: 250,
      items: [{ id: panel.id, type: 'TEST', price: 100 }, { id: profile.id, type: 'PROFILE', price: 150 }],
    }, new Date());
    const orderId = created.orderId;
    await tx.payment.create({ data: { tenantId, orderId, branchId: branch.id, method: 'cash', amount: 250 } });
    const list = await capture.getWorklist(tenantId, new Date(), branch.id);
    expect(list.orders.map((o) => o.orderId)).toContain(orderId);
    expect((await capture.getWorklist(tenantId, new Date(), branch.id + 1)).orders).toHaveLength(0);
    const order = await capture.getOrder(tenantId, orderId);
    expect(order.pending).toHaveLength(8);
    expect(order.samples).toHaveLength(0);
    const entries = order.pending.map((p, i) => ({ orderItemId: p.orderItemId, parameterId: p.parameterId, value: String(10 + i) }));
    await capture.saveOrderResults(tenantId, orderId, entries.slice(0, 1));
    await expect(delivery.release(actor, orderId, 'print', undefined)).rejects.toBeInstanceOf(IncompleteResultsError);
    expect(await tx.orderReport.count({ where: { orderId } })).toBe(0);
    await capture.saveOrderResults(tenantId, orderId, entries.slice(1));
    expect((await capture.getOrder(tenantId, orderId)).captured).toHaveLength(8);
    expect((await capture.getWorklist(tenantId)).orders).toHaveLength(0);
    const summaries = await delivery.listDeliveryOrders(tenantId, branch.id, '', 'pendientes');
    expect(summaries[0]).toMatchObject({ state: 'lista', totalItems: 2, validatedItems: 2, balance: '0.00' });
    const first = await delivery.release(actor, orderId, 'print', undefined);
    expect(first.kind).toBe('released');
    expect(rendered[0].resultsByArea[0].items).toHaveLength(8);
    expect(rendered[0].resultsByArea[0].items.map((r) => r.testName)).toEqual(expect.arrayContaining([
      'Biometría · Hemoglobina', 'Biometría · Hematocrito', 'Biometría · Leucocitos', 'Química · Glucosa', 'Química · Colesterol',
    ]));
    expect(rendered[0].resultsByArea[0].items.map((r) => r.resultValue).sort()).toEqual(entries.map((e) => e.value).sort());
    const second = await delivery.release(actor, orderId, 'counter', undefined);
    expect(second).toEqual(first);
    expect(rendered).toHaveLength(1);
    expect((await tx.order.findUniqueOrThrow({ where: { id: orderId } })).resultsDeliveredAt).not.toBeNull();
    await expect(capture.saveOrderResults(tenantId, orderId, entries)).rejects.toThrow();

    // Respeta el rastreo cuando sí existen muestras y no incluye órdenes canceladas.
    const other = await orders.createOrder(tenantId, {
      patientId: patient.id, branchId: branch.id, items: [{ id: panel.id, type: 'TEST', price: 100 }],
    }, new Date());
    const sample = await tx.sample.create({ data: { tenantId, orderId: other.orderId, barcode: `QA-${tenantId}`, status: 'collected' } });
    expect((await capture.getWorklist(tenantId)).orders).toHaveLength(0);
    await tx.sample.update({ where: { id: sample.id }, data: { status: 'received' } });
    expect((await capture.getWorklist(tenantId)).orders).toHaveLength(1);
    await tx.order.update({ where: { id: other.orderId }, data: { status: 'cancelled' } });
    expect((await capture.getWorklist(tenantId)).orders).toHaveLength(0);
    completed = true;
    throw rollback;
  }, { timeout: 60000 })).rejects.toBe(rollback);
  expect(completed).toBe(true);
}, 65000);
