import assert from 'node:assert/strict';
import test from 'node:test';
import { cobro } from '../dominio/auditoria.escenarios';
import { HASH_INICIAL, verificarCadena } from '../dominio/auditoria.rules';
import type { RegistroAuditoria } from '../dominio/auditoria.types';
import { registrarAuditoria } from './registrar-auditoria';
import { conAuditoria } from './tx-auditoria.escenarios';

const USUARIOS = [
  { id: 1, fullName: 'Laura Méndez', role: 'admin', branchId: 1 },
  { id: 4, fullName: 'Andrea Ruiz', role: 'chemist', branchId: 2 },
];
const SUCURSALES = [
  { id: 1, name: 'Clínica Central' },
  { id: 2, name: 'Clínica Norte' },
];

function comoRegistro(data: Record<string, unknown>, id: number): RegistroAuditoria {
  return {
    id,
    tenantId: data.tenantId as number,
    secuencia: data.sequence as number,
    usuarioId: data.userId as number | null,
    usuario: data.userName as string,
    rol: data.userRole as string | null,
    sucursalId: data.branchId as number | null,
    sucursal: data.branchName as string | null,
    modulo: data.module as string,
    accion: data.action as string,
    entidad: data.entity as string,
    entidadId: data.entityId as number | null,
    ordenId: data.orderId as number | null,
    folio: data.folio as string | null,
    resumen: data.summary as string,
    antes: data.before as string | null,
    despues: data.after as string | null,
    fecha: data.occurredAt as Date,
    hashAnterior: data.prevHash as string,
    hash: data.hash as string,
  };
}

test('HU 7.4 · encadena los registros y la cadena resultante se verifica íntegra', async () => {
  const { tx, escritas } = conAuditoria({}, USUARIOS, SUCURSALES);
  await registrarAuditoria(tx as never, 1, { usuarioId: 1, nombre: 'Laura Méndez', rol: 'admin', sucursalId: 1 }, cobro(10, '250.00'), new Date('2026-11-25T15:00:00.000Z'));
  await registrarAuditoria(tx as never, 1, { usuarioId: 4, nombre: 'Andrea Ruiz', rol: 'chemist', sucursalId: 2 }, cobro(11, '90.00'), new Date('2026-11-25T15:01:00.000Z'));

  assert.equal(escritas.length, 2);
  assert.equal(escritas[0].data.sequence, 1);
  assert.equal(escritas[0].data.prevHash, HASH_INICIAL);
  assert.equal(escritas[1].data.sequence, 2);
  assert.equal(escritas[1].data.prevHash, escritas[0].data.hash);

  const registros = escritas.map((escrita, indice) => comoRegistro(escrita.data, indice + 1));
  const integridad = verificarCadena(registros, { secuencia: 2, hash: escritas[1].data.hash as string }, true, new Date());
  assert.equal(integridad.integra, true);
});

test('HU 7.4 · confirma al usuario contra la base aunque la sesión solo traiga el nombre', async () => {
  const { tx, escritas } = conAuditoria({}, USUARIOS, SUCURSALES);
  await registrarAuditoria(tx as never, 1, { usuarioId: null, nombre: 'Andrea Ruiz', rol: null, sucursalId: null }, cobro(10, '250.00'));
  const data = escritas[0].data;
  assert.equal(data.userId, 4);
  assert.equal(data.userRole, 'chemist');
  // Sin sucursal en la sesión se toma la asignada al usuario.
  assert.equal(data.branchId, 2);
  assert.equal(data.branchName, 'Clínica Norte');
});

test('HU 7.4 · la sucursal de la sesión manda sobre la asignada al usuario', async () => {
  const { tx, escritas } = conAuditoria({}, USUARIOS, SUCURSALES);
  await registrarAuditoria(tx as never, 1, { usuarioId: 4, nombre: 'Andrea Ruiz', rol: 'chemist', sucursalId: 1 }, cobro(10, '250.00'));
  assert.equal(escritas[0].data.branchName, 'Clínica Central');
});

test('HU 7.4 · un usuario desconocido queda con su nombre y la sucursal del registro afectado', async () => {
  const { tx, escritas } = conAuditoria({}, USUARIOS, SUCURSALES);
  await registrarAuditoria(tx as never, 1, { usuarioId: null, nombre: 'Externo', rol: null, sucursalId: 77 }, { ...cobro(10, '250.00'), sucursalRespaldoId: 2 });
  const data = escritas[0].data;
  assert.equal(data.userId, null);
  assert.equal(data.userName, 'Externo');
  assert.equal(data.branchName, 'Clínica Norte');
});
