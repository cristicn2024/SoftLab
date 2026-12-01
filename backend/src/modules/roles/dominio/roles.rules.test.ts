import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizarNombre,
  normalizarPermisos,
  quitaPermisoAdministracion,
  RolInvalidoError,
  validarNombre,
} from './roles.rules';
import { catalogoDePermisos, CLAVES_PERMISO, PERMISO_ADMINISTRACION } from './roles.catalogo';

test('valida y limpia el nombre del rol', () => {
  assert.equal(validarNombre('  Químico   Analista  '), 'Químico Analista');
  assert.throws(() => validarNombre('   '), RolInvalidoError);
  assert.throws(() => validarNombre('A'), RolInvalidoError);
  assert.throws(() => validarNombre('x'.repeat(61)), RolInvalidoError);
});

test('normaliza el nombre sin distinguir mayúsculas, acentos ni espacios', () => {
  assert.equal(normalizarNombre(' Químico   Analista '), 'quimico analista');
  assert.equal(normalizarNombre('QUIMICO ANALISTA'), normalizarNombre('químico analista'));
});

test('exige al menos un permiso y rechaza claves desconocidas', () => {
  assert.throws(() => normalizarPermisos([]), RolInvalidoError);
  assert.throws(() => normalizarPermisos(undefined), RolInvalidoError);
  assert.throws(() => normalizarPermisos(['permiso.inventado']), RolInvalidoError);
  assert.deepEqual(
    normalizarPermisos([
      'resultados.captura',
      'recepcion.pacientes_ordenes',
      'resultados.captura',
    ]),
    ['recepcion.pacientes_ordenes', 'resultados.captura'],
  );
});

test('detecta cuando se retira el permiso de administración', () => {
  assert.equal(
    quitaPermisoAdministracion([PERMISO_ADMINISTRACION], ['resultados.captura']),
    true,
  );
  assert.equal(
    quitaPermisoAdministracion([PERMISO_ADMINISTRACION], [PERMISO_ADMINISTRACION]),
    false,
  );
  assert.equal(quitaPermisoAdministracion(['resultados.captura'], []), false);
});

test('el catálogo de permisos conserva las siete claves esperadas', () => {
  const catalogo = catalogoDePermisos();
  const claves = catalogo.flatMap(modulo => modulo.submodules.map(submodulo => submodulo.key));
  assert.equal(claves.length, 7);
  assert.deepEqual([...CLAVES_PERMISO].sort(), claves.slice().sort());
  assert.ok(claves.includes(PERMISO_ADMINISTRACION));
});
