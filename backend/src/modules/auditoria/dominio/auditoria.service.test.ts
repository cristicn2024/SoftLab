import assert from 'node:assert/strict';
import test from 'node:test';
import { ANDREA, cobro, FakeAuditoriaRepository, LAURA, modificacion } from './auditoria.escenarios';
import { BitacoraSoloAdministradorError } from './auditoria.errors';
import { leerFiltro } from './auditoria.rules';
import { AuditoriaService } from './auditoria.service';

const ADMIN = { tenantId: 1, nombre: 'Laura Méndez', rol: 'admin' as const };
const QUIMICA = { tenantId: 1, nombre: 'Andrea Ruiz', rol: 'chemist' as const };

function escenario(): FakeAuditoriaRepository {
  const repositorio = new FakeAuditoriaRepository();
  repositorio.registrar(1, LAURA, cobro(10, '250.00'), new Date(2026, 10, 24, 9, 0));
  repositorio.registrar(1, ANDREA, modificacion(11, 501, '95', '130'), new Date(2026, 10, 25, 10, 30));
  repositorio.registrar(2, LAURA, cobro(99, '10.00'), new Date(2026, 10, 25, 11, 0));
  return repositorio;
}

test('HU 7.4 · el administrador ve la bitácora de su laboratorio, la más reciente primero', async () => {
  const servicio = new AuditoriaService(escenario());
  const pagina = await servicio.listar(ADMIN, leerFiltro({}));
  assert.equal(pagina.total, 2);
  assert.deepEqual(pagina.registros.map((r) => r.accion), ['Modificó resultado', 'Registró cobro']);
  assert.deepEqual(pagina.usuarios, ['Andrea Ruiz', 'Laura Méndez']);
  assert.equal(pagina.paginas, 1);
});

test('HU 7.4 · filtra por usuario, módulo, orden y fechas', async () => {
  const servicio = new AuditoriaService(escenario());
  assert.equal((await servicio.listar(ADMIN, leerFiltro({ usuario: 'Andrea Ruiz' }))).total, 1);
  assert.equal((await servicio.listar(ADMIN, leerFiltro({ modulo: 'cobro' }))).registros[0].ordenId, 10);
  assert.equal((await servicio.listar(ADMIN, leerFiltro({ orden: '11' }))).registros[0].entidadId, 501);
  assert.equal((await servicio.listar(ADMIN, leerFiltro({ desde: '2026-11-25', hasta: '2026-11-25' }))).total, 1);
});

test('HU 7.4 CA3 · la modificación muestra el valor original y el nuevo', async () => {
  const servicio = new AuditoriaService(escenario());
  const pagina = await servicio.listar(ADMIN, leerFiltro({ modulo: 'resultados' }));
  const registro = pagina.registros[0];
  assert.equal(registro.usuario, 'Andrea Ruiz');
  assert.equal(registro.sucursal, 'Clínica Norte');
  assert.deepEqual(registro.cambios.find((c) => c.campo === 'valor'), { campo: 'valor', antes: '95', despues: '130' });
});

test('HU 7.4 · solo el administrador consulta la bitácora y su integridad', async () => {
  const servicio = new AuditoriaService(escenario());
  await assert.rejects(servicio.listar(QUIMICA, leerFiltro({})), BitacoraSoloAdministradorError);
  await assert.rejects(servicio.listar({ tenantId: 1, nombre: 'Sin rol' }, leerFiltro({})), BitacoraSoloAdministradorError);
  await assert.rejects(servicio.verificarIntegridad(QUIMICA), BitacoraSoloAdministradorError);
});

test('HU 7.4 CA2 · verifica la integridad de la cadena del laboratorio', async () => {
  const repositorio = escenario();
  const servicio = new AuditoriaService(repositorio);
  const integra = await servicio.verificarIntegridad(ADMIN);
  assert.equal(integra.integra, true);
  assert.equal(integra.totalRegistros, 2);

  repositorio.registros[1].despues = JSON.stringify({ valor: '96' });
  const alterada = await servicio.verificarIntegridad(ADMIN);
  assert.equal(alterada.integra, false);
  assert.equal(alterada.problema?.secuencia, 2);
});

test('HU 7.4 · filtra por sucursal y ofrece las sucursales con registros', async () => {
  const servicio = new AuditoriaService(escenario());
  const pagina = await servicio.listar(ADMIN, leerFiltro({ sucursal: 'Clínica Norte' }));
  assert.equal(pagina.total, 1);
  assert.equal(pagina.registros[0].usuario, 'Andrea Ruiz');
  assert.deepEqual(pagina.sucursales, ['Clínica Central', 'Clínica Norte']);
  assert.equal((await servicio.listar(ADMIN, leerFiltro({ sucursal: 'todas' }))).total, 2);
});

test('HU 7.4 · muestra la cuenta del usuario', async () => {
  const servicio = new AuditoriaService(escenario());
  const pagina = await servicio.listar(ADMIN, leerFiltro({}));
  assert.deepEqual(pagina.registros.map((r) => r.cuenta), ['andrea.ruiz', 'laura.mendez']);
});
