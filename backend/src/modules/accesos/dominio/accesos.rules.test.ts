import assert from 'node:assert/strict';
import test from 'node:test';
import { AsignacionInvalidaError, SucursalDeSesionRequeridaError } from './accesos.errors';
import { leerSolicitud, MAX_SUCURSALES, planearAsignacion, sucursalesPermitidas, validarSesionPropia } from './accesos.rules';

test('lee una o varias sucursales con principal opcional', () => {
  assert.deepEqual(leerSolicitud({ sucursalIds: [4] }), { sucursalIds: [4], principalId: null });
  assert.deepEqual(leerSolicitud({ sucursalIds: [4, 8], principalId: 8 }), { sucursalIds: [4, 8], principalId: 8 });
  assert.deepEqual(leerSolicitud({ sucursalIds: [], principalId: null }), { sucursalIds: [], principalId: null });
});

test('rechaza solicitudes mal formadas', () => {
  const invalidas: unknown[] = [
    null,
    [],
    {},
    { sucursalIds: '4' },
    { sucursalIds: [0] },
    { sucursalIds: [1.5] },
    { sucursalIds: ['4'] },
    { sucursalIds: [4, 4] },
    { sucursalIds: [4], principalId: 8 },
    { sucursalIds: [4], principalId: '4' },
    { sucursalIds: [4], rol: 'admin' },
    { sucursalIds: Array.from({ length: MAX_SUCURSALES + 1 }, (_, i) => i + 1) },
  ];
  for (const cuerpo of invalidas) {
    assert.throws(() => leerSolicitud(cuerpo), AsignacionInvalidaError, JSON.stringify(cuerpo));
  }
});

test('la principal elegida se separa de las adicionales', () => {
  const nueva = planearAsignacion({ principalId: 4, extras: [] }, { sucursalIds: [9, 4, 8], principalId: 8 });
  assert.deepEqual(nueva, { principalId: 8, extras: [4, 9] });
  assert.deepEqual(sucursalesPermitidas(nueva), [8, 4, 9]);
});

test('sin principal explícita se conserva la actual si sigue permitida', () => {
  assert.deepEqual(planearAsignacion({ principalId: 4, extras: [] }, { sucursalIds: [8, 4], principalId: null }), { principalId: 4, extras: [8] });
});

test('si se retira la principal actual, la primera elegida toma su lugar', () => {
  assert.deepEqual(planearAsignacion({ principalId: 4, extras: [8] }, { sucursalIds: [9, 8], principalId: null }), { principalId: 9, extras: [8] });
});

test('una lista vacía retira todas las sucursales', () => {
  const nueva = planearAsignacion({ principalId: 4, extras: [8] }, { sucursalIds: [], principalId: null });
  assert.deepEqual(nueva, { principalId: null, extras: [] });
  assert.deepEqual(sucursalesPermitidas(nueva), []);
});

test('el administrador no puede quitarse la sucursal de su sesión activa', () => {
  const sesion = { usuarioId: 2, sucursalId: 4 };
  assert.throws(() => validarSesionPropia(2, sesion, { principalId: 8, extras: [] }), SucursalDeSesionRequeridaError);
  assert.doesNotThrow(() => validarSesionPropia(2, sesion, { principalId: 8, extras: [4] }));
  assert.doesNotThrow(() => validarSesionPropia(3, sesion, { principalId: null, extras: [] }));
});
