import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CredencialesInvalidasError,
  CuentaDesactivadaError,
  MotivoObligatorioError,
  NoPuedeDesactivarseASiMismoError,
  SucursalSinPermisoError,
  UltimoAdministradorError,
  UsuarioNoEncontradoError,
  UsuarioYaActivoError,
  UsuarioYaInactivoError,
} from './usuarios.errors';
import { CLAVE_DE_PRUEBA, escenarioBase } from './usuarios.escenarios';
import { claveCorrecta, nombreDeUsuario } from './usuarios.rules';
import { UsuariosService } from './usuarios.service';

const AHORA = new Date(2026, 10, 30, 10, 0);
const ADMIN = { usuarioId: 1, nombre: 'Laura Méndez' };

function preparar() {
  const repositorio = escenarioBase();
  return { repositorio, servicio: new UsuariosService(repositorio) };
}

test('la lista muestra usuario, sucursal y cuántas cuentas están activas', async () => {
  const { servicio } = preparar();
  const lista = await servicio.listar(1);
  assert.equal(lista.total, 3);
  assert.equal(lista.activos, 3);
  const pablo = lista.usuarios.find((usuario) => usuario.id === 3);
  assert.equal(pablo?.username, 'pablo.rios');
  assert.equal(pablo?.branchName, 'Clínica Norte');
  assert.equal(lista.usuarios.find((usuario) => usuario.id === 1)?.branchName, 'Todas');
});

test('CA 1: al desactivar, la cuenta queda inactiva y ya no puede iniciar sesión', async () => {
  const { servicio } = preparar();
  const detalle = await servicio.desactivar(1, 3, '  Dejó de laborar en el laboratorio ', ADMIN, AHORA);
  assert.equal(detalle.isActive, false);
  assert.equal(detalle.deactivationReason, 'Dejó de laborar en el laboratorio');
  assert.equal(detalle.deactivatedBy, 'Laura Méndez');

  await assert.rejects(
    servicio.iniciarSesion(1, { usuario: 'pablo.rios', clave: CLAVE_DE_PRUEBA }, AHORA),
    CuentaDesactivadaError,
  );
});

test('CA 1: una sesión abierta se corta en la siguiente petición', async () => {
  const { servicio } = preparar();
  await servicio.revisarSesion(1, 3);
  await servicio.desactivar(1, 3, 'Baja', ADMIN, AHORA);
  await assert.rejects(servicio.revisarSesion(1, 3), CuentaDesactivadaError);
  await servicio.revisarSesion(1, 999);
});

test('CA 2: desactivar no borra la cuenta ni sus acciones y deja el movimiento en la bitácora', async () => {
  const { servicio, repositorio } = preparar();
  await servicio.desactivar(1, 3, 'Baja', ADMIN, AHORA);
  assert.equal(repositorio.cuentas.length, 3);
  const detalle = await servicio.detalle(1, 3);
  assert.equal(detalle.accionesRegistradas, 1284);
  assert.equal(detalle.historial.length, 1);
  assert.equal(detalle.historial[0].action, 'deactivated');
  assert.equal(detalle.historial[0].performedByName, 'Laura Méndez');
});

test('el motivo es obligatorio', async () => {
  const { servicio, repositorio } = preparar();
  await assert.rejects(servicio.desactivar(1, 3, '   ', ADMIN, AHORA), MotivoObligatorioError);
  assert.equal(repositorio.cuentas.find((cuenta) => cuenta.id === 3)?.isActive, true);
});

test('no se puede desactivar dos veces, a uno mismo ni al último administrador', async () => {
  const { servicio } = preparar();
  await servicio.desactivar(1, 3, 'Baja', ADMIN, AHORA);
  await assert.rejects(servicio.desactivar(1, 3, 'Otra vez', ADMIN, AHORA), UsuarioYaInactivoError);
  await assert.rejects(servicio.desactivar(1, 1, 'Me voy', ADMIN, AHORA), NoPuedeDesactivarseASiMismoError);
  await assert.rejects(servicio.desactivar(1, 1, 'Baja', { nombre: 'Otro' }, AHORA), UltimoAdministradorError);
  await assert.rejects(servicio.desactivar(1, 99, 'Baja', ADMIN, AHORA), UsuarioNoEncontradoError);
});

test('reactivar devuelve el acceso y también queda en la bitácora', async () => {
  const { servicio } = preparar();
  await assert.rejects(servicio.reactivar(1, 3, 'Regresó', ADMIN, AHORA), UsuarioYaActivoError);
  await servicio.desactivar(1, 3, 'Baja', ADMIN, AHORA);
  const detalle = await servicio.reactivar(1, 3, 'Regresó a laborar', ADMIN, new Date(2026, 11, 1));
  assert.equal(detalle.isActive, true);
  assert.equal(detalle.historial[0].action, 'reactivated');
  const sesion = await servicio.iniciarSesion(1, { usuario: 'pablo.rios', clave: CLAVE_DE_PRUEBA }, AHORA);
  assert.equal(sesion.usuarioId, 3);
});

test('el inicio de sesión rechaza contraseña incorrecta sin revelar si la cuenta está inactiva', async () => {
  const { servicio } = preparar();
  await servicio.desactivar(1, 3, 'Baja', ADMIN, AHORA);
  await assert.rejects(servicio.iniciarSesion(1, { usuario: 'pablo.rios', clave: 'mala' }, AHORA), CredencialesInvalidasError);
  await assert.rejects(servicio.iniciarSesion(1, { usuario: 'nadie', clave: 'x' }, AHORA), CredencialesInvalidasError);
});

test('el inicio de sesión respeta la sucursal asignada y registra el último acceso', async () => {
  const { servicio, repositorio } = preparar();
  await assert.rejects(
    servicio.iniciarSesion(1, { usuario: 'karla.ibarra', clave: CLAVE_DE_PRUEBA, branchId: 20 }, AHORA),
    SucursalSinPermisoError,
  );
  const sesion = await servicio.iniciarSesion(1, { usuario: 'KARLA.IBARRA', clave: CLAVE_DE_PRUEBA }, AHORA);
  assert.equal(sesion.sucursal, 'Clínica Central');
  assert.equal(repositorio.cuentas.find((cuenta) => cuenta.id === 2)?.lastLoginAt, AHORA);

  const admin = await servicio.iniciarSesion(1, { usuario: 'laura.mendez@lab.demo', clave: CLAVE_DE_PRUEBA, branchId: 20 }, AHORA);
  assert.equal(admin.sucursal, 'Clínica Norte');
});

test('reglas: nombre de usuario y verificación de contraseña', () => {
  assert.equal(nombreDeUsuario('pablo.rios@lab.demo'), 'pablo.rios');
  assert.equal(claveCorrecta('x', 'texto-plano'), false);
});
