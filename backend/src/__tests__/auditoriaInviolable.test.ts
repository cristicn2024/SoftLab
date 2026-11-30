// HU 7.4 CA2 · Contra MySQL real: la base rechaza modificar o borrar la bitácora.
// Todo corre dentro de una transacción que se revierte al final, para no dejar registros de prueba
// (que, justamente, ya no se podrían borrar).
import { AuditoriaPrismaRepository } from '../modules/auditoria/infra/auditoria-prisma.repository';
import { registrarAuditoria } from '../modules/auditoria/infra/registrar-auditoria';
import { prisma } from './prisma-pruebas';

jest.setTimeout(30000);

class Revertir extends Error {}

describe('HU 7.4 · Bitácora inviolable en MySQL', () => {
  let tenantId: number;

  beforeAll(async () => {
    const tenant = await prisma.tenant.findFirst({ orderBy: { id: 'asc' } });
    if (!tenant) throw new Error('La base no tiene laboratorios; corre npm run db:seed.');
    tenantId = tenant.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('los triggers de protección están instalados', async () => {
    const cadena = await new AuditoriaPrismaRepository(prisma as never).cadena(tenantId);
    expect(cadena.protegidaEnBaseDeDatos).toBe(true);
  });

  it('registra la acción y rechaza UPDATE y DELETE sobre ella', async () => {
    const intentos: Record<string, string> = {};

    await expect(
      prisma.$transaction(async (tx) => {
        await registrarAuditoria(tx, tenantId, { usuarioId: null, nombre: 'Prueba HU 7.4', rol: 'admin', sucursalId: null }, {
          modulo: 'resultados',
          accion: 'Modificó resultado',
          entidad: 'resultado',
          entidadId: null,
          ordenId: null,
          folio: null,
          resumen: 'Prueba de inviolabilidad',
          antes: { valor: '95' },
          despues: { valor: '130' },
        });
        const registro = await tx.auditLog.findFirstOrThrow({ where: { tenantId }, orderBy: { sequence: 'desc' } });
        expect(registro.userName).toBe('Prueba HU 7.4');

        const intentar = async (nombre: string, accion: () => Promise<unknown>) => {
          try {
            await accion();
            intentos[nombre] = 'permitido';
          } catch (error) {
            intentos[nombre] = String((error as Error).message);
          }
        };
        await intentar('update', () => tx.auditLog.update({ where: { id: registro.id }, data: { after: '{"valor":"96"}' } }));
        await intentar('delete', () => tx.auditLog.delete({ where: { id: registro.id } }));
        await intentar('deleteMany', () => tx.auditLog.deleteMany({ where: { tenantId } }));
        await intentar('sql', () => tx.$executeRaw`DELETE FROM audit_logs WHERE id = ${registro.id}`);

        const sigue = await tx.auditLog.findUnique({ where: { id: registro.id } });
        expect(sigue?.after).toBe(registro.after);
        throw new Revertir();
      }),
    ).rejects.toBeInstanceOf(Revertir);

    for (const nombre of ['update', 'delete', 'deleteMany', 'sql']) {
      expect(intentos[nombre]).toMatch(/inviolable/);
    }
  });
});
