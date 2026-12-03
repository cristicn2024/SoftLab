import assert from 'node:assert/strict';
import test from 'node:test';
import { ANDREA, cobro, FakeAuditoriaRepository, LAURA, modificacion } from './auditoria.escenarios';
import { FiltroAuditoriaInvalidoError } from './auditoria.errors';
import {
  actorDeSesion,
  aVisible,
  calcularHash,
  cambiosEntre,
  encadenar,
  HASH_INICIAL,
  jsonCanonico,
  leerFiltro,
  verificarCadena,
} from './auditoria.rules';

const AHORA = new Date('2026-11-25T18:00:00.000Z');

function bitacora(): FakeAuditoriaRepository {
  const repositorio = new FakeAuditoriaRepository();
  repositorio.registrar(1, LAURA, cobro(10, '250.00'), new Date('2026-11-25T15:00:00.123Z'));
  repositorio.registrar(1, ANDREA, modificacion(11, 501, '95', '130'), new Date('2026-11-25T16:30:00.456Z'));
  repositorio.registrar(1, LAURA, cobro(12, '80.00'), new Date('2026-11-25T17:45:00.789Z'));
  return repositorio;
}

async function verificar(repositorio: FakeAuditoriaRepository) {
  const cadena = await repositorio.cadena(1);
  return verificarCadena(cadena.registros, cadena.cabeza, cadena.protegidaEnBaseDeDatos, AHORA);
}

test('HU 7.4 · el JSON canónico no depende del orden de las llaves', () => {
  assert.equal(jsonCanonico({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: null } }), '{"a":{"c":null,"d":[2,{"y":2,"z":1}]},"b":1}');
  assert.equal(jsonCanonico({ a: 1, b: undefined }), '{"a":1}');
});

test('HU 7.4 CA1 · cada registro guarda usuario, hora exacta, sucursal y qué cambió', () => {
  const registro = encadenar(1, null, ANDREA, modificacion(11, 501, '95', '130'), new Date('2026-11-25T16:30:00.456Z'));
  assert.equal(registro.secuencia, 1);
  assert.equal(registro.hashAnterior, HASH_INICIAL);
  assert.equal(registro.usuario, 'Andrea Ruiz');
  assert.equal(registro.rol, 'chemist');
  assert.equal(registro.sucursal, 'Clínica Norte');
  assert.equal(registro.fecha.toISOString(), '2026-11-25T16:30:00.456Z');
  assert.equal(JSON.parse(registro.antes!).valor, '95');
  assert.equal(JSON.parse(registro.despues!).valor, '130');
  assert.match(registro.hash, /^[0-9a-f]{64}$/);
});

test('HU 7.4 · cada eslabón apunta al hash del anterior', () => {
  const repositorio = bitacora();
  const [primero, segundo, tercero] = repositorio.registros;
  assert.equal(primero.hashAnterior, HASH_INICIAL);
  assert.equal(segundo.hashAnterior, primero.hash);
  assert.equal(tercero.hashAnterior, segundo.hash);
  assert.deepEqual([primero.secuencia, segundo.secuencia, tercero.secuencia], [1, 2, 3]);
});

test('HU 7.4 CA2 · una bitácora sin alteraciones se verifica íntegra', async () => {
  const integridad = await verificar(bitacora());
  assert.equal(integridad.integra, true);
  assert.equal(integridad.totalRegistros, 3);
  assert.equal(integridad.problema, null);
  assert.equal(integridad.protegidaEnBaseDeDatos, true);
});

test('HU 7.4 CA2 · detecta un valor original alterado después de guardarse', async () => {
  const repositorio = bitacora();
  repositorio.registros[1].antes = JSON.stringify({ parametro: 'Glucosa en ayuno', valor: '128', bandera: 'H' });
  const integridad = await verificar(repositorio);
  assert.equal(integridad.integra, false);
  assert.equal(integridad.problema?.secuencia, 2);
  assert.match(integridad.problema!.motivo, /alterado/);
});

test('HU 7.4 CA2 · detecta que alguien cambió el usuario o la hora de un registro', async () => {
  const otroUsuario = bitacora();
  otroUsuario.registros[0].usuario = 'Carlos Ibarra';
  assert.equal((await verificar(otroUsuario)).problema?.secuencia, 1);

  const otraHora = bitacora();
  otraHora.registros[2].fecha = new Date('2026-11-25T09:00:00.000Z');
  assert.equal((await verificar(otraHora)).problema?.secuencia, 3);
});

test('HU 7.4 CA2 · detecta un registro borrado en medio de la cadena', async () => {
  const repositorio = bitacora();
  repositorio.registros.splice(1, 1);
  const integridad = await verificar(repositorio);
  assert.equal(integridad.integra, false);
  assert.match(integridad.problema!.motivo, /Falta el registro 2/);
});

test('HU 7.4 CA2 · detecta registros borrados al final aunque la cadena restante sea válida', async () => {
  const repositorio = bitacora();
  repositorio.registros.pop();
  const integridad = await verificar(repositorio);
  assert.equal(integridad.integra, false);
  assert.match(integridad.problema!.motivo, /debería tener 3 registros y tiene 2/);
});

test('HU 7.4 CA2 · detecta un registro recalculado que ya no encadena con el siguiente', async () => {
  const repositorio = bitacora();
  const falso = repositorio.registros[1];
  falso.despues = JSON.stringify({ parametro: 'Glucosa en ayuno', valor: '96', bandera: 'Normal' });
  falso.hash = calcularHash(falso, falso.hashAnterior);
  const integridad = await verificar(repositorio);
  assert.equal(integridad.integra, false);
  assert.equal(integridad.problema?.secuencia, 3);
});

test('HU 7.4 · informa cuando la base no tiene los triggers de protección', async () => {
  const repositorio = bitacora();
  repositorio.protegida = false;
  const integridad = await verificar(repositorio);
  assert.equal(integridad.integra, true);
  assert.equal(integridad.protegidaEnBaseDeDatos, false);
});

test('HU 7.4 · la bitácora vacía es íntegra', () => {
  const integridad = verificarCadena([], null, true, AHORA);
  assert.equal(integridad.integra, true);
  assert.equal(integridad.ultimoHash, null);
});

test('HU 7.4 CA3 · lista el valor original y el nuevo de cada campo que cambió', () => {
  const cambios = cambiosEntre(
    { parametro: 'Glucosa', valor: '95', bandera: 'Normal' },
    { parametro: 'Glucosa', valor: '130', bandera: 'H' },
  );
  assert.deepEqual(cambios, [
    { campo: 'bandera', antes: 'Normal', despues: 'H' },
    { campo: 'valor', antes: '95', despues: '130' },
  ]);
  assert.deepEqual(cambiosEntre(null, { valor: '95' }), [{ campo: 'valor', antes: null, despues: '95' }]);
});

test('HU 7.4 · el registro visible trae antes, después y los cambios ya calculados', () => {
  const repositorio = bitacora();
  const visible = aVisible(repositorio.registros[1]);
  assert.equal(visible.usuario, 'Andrea Ruiz');
  assert.equal(visible.sucursal, 'Clínica Norte');
  assert.deepEqual(visible.antes, { bandera: 'Normal', parametro: 'Glucosa en ayuno', valor: '95' });
  assert.deepEqual(visible.cambios.map((c) => c.campo), ['bandera', 'valor']);
});

test('HU 7.4 · lee la sesión como actor de auditoría', () => {
  assert.deepEqual(actorDeSesion({ tenantId: 1, nombre: 'Laura Méndez', rol: 'admin', usuarioId: 3, sucursalId: 2 }), {
    usuarioId: 3,
    nombre: 'Laura Méndez',
    rol: 'admin',
    sucursalId: 2,
  });
  assert.deepEqual(actorDeSesion({ tenantId: 1, nombre: 'Sin datos' }), { usuarioId: null, nombre: 'Sin datos', rol: null, sucursalId: null });
});

test('HU 7.4 · lee los filtros de la bitácora', () => {
  const filtro = leerFiltro({ usuario: 'Laura Méndez', modulo: 'cobro', orden: '15', desde: '2026-11-01', hasta: '2026-11-25', pagina: '2' });
  assert.equal(filtro.usuario, 'Laura Méndez');
  assert.equal(filtro.modulo, 'cobro');
  assert.equal(filtro.ordenId, 15);
  assert.equal(filtro.pagina, 2);
  assert.equal(filtro.desde?.getDate(), 1);
  assert.equal(filtro.hasta?.getHours(), 23);

  const vacio = leerFiltro({ modulo: 'todos', usuario: 'todos' });
  assert.equal(vacio.usuario, null);
  assert.equal(vacio.modulo, null);
  assert.equal(vacio.pagina, 1);
});

test('HU 7.4 · rechaza filtros inválidos', () => {
  assert.throws(() => leerFiltro({ modulo: 'inventario' }), FiltroAuditoriaInvalidoError);
  assert.throws(() => leerFiltro({ desde: '25/11/2026' }), FiltroAuditoriaInvalidoError);
  assert.throws(() => leerFiltro({ desde: '2026-02-30' }), FiltroAuditoriaInvalidoError);
  assert.throws(() => leerFiltro({ desde: '2026-11-25', hasta: '2026-11-01' }), FiltroAuditoriaInvalidoError);
  assert.throws(() => leerFiltro({ orden: '-3' }), FiltroAuditoriaInvalidoError);
});
