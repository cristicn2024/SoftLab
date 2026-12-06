import test from 'node:test'
import assert from 'node:assert/strict'
import {
  alternarEstudio,
  filtrarEstudios,
  formatoPesos,
  formularioACuerpo,
  formularioVacio,
  PASO_CONFIRMACION,
  PASO_DATOS,
  PASO_ESTUDIOS,
  PASO_PRECIO,
  perfilAFormulario,
  problemaDePaso,
  sumaEnCentavos,
} from './formularioPerfil.ts'

const ESTUDIOS = [
  { id: 1, code: 'COL', name: 'Colesterol total', price: '120.50', status: true },
  { id: 2, code: 'TRI', name: 'Triglicéridos', price: '130', status: true },
  { id: 3, code: 'HDL', name: 'Colesterol HDL', price: '99.99', status: false },
]

test('cada paso valida sus datos', () => {
  const vacio = formularioVacio()
  assert.equal(problemaDePaso(vacio, PASO_DATOS), 'Completa la clave y el nombre del perfil.')
  assert.equal(problemaDePaso(vacio, PASO_ESTUDIOS), 'Selecciona al menos un estudio para el perfil.')
  assert.equal(problemaDePaso(vacio, PASO_PRECIO), 'Escribe el precio del perfil, por ejemplo $320.00.')
  assert.equal(problemaDePaso(vacio, PASO_CONFIRMACION), 'Completa la clave y el nombre del perfil.')
  const listo = { code: 'LIP', name: 'Perfil lipídico', status: true, testIds: [1, 2], price: '$230.00' }
  assert.equal(problemaDePaso(listo, PASO_CONFIRMACION), '')
  assert.deepEqual(formularioACuerpo(listo), { code: 'LIP', name: 'Perfil lipídico', price: '230.00', status: true, testIds: [1, 2] })
  assert.equal(formularioACuerpo({ ...listo, testIds: [] }), null)
})

test('suma precios en centavos y alterna estudios', () => {
  assert.equal(sumaEnCentavos(ESTUDIOS, [1, 3]), 22049)
  assert.equal(formatoPesos(22049), '$220.49')
  assert.deepEqual(alternarEstudio([1], 2), [1, 2])
  assert.deepEqual(alternarEstudio([1, 2], 1), [2])
})

test('busca estudios por clave o nombre sin acentos', () => {
  assert.deepEqual(filtrarEstudios(ESTUDIOS, 'trigliceridos').map((e) => e.id), [2])
  assert.deepEqual(filtrarEstudios(ESTUDIOS, 'colesterol hdl').map((e) => e.id), [3])
  assert.deepEqual(filtrarEstudios(ESTUDIOS, '  ').map((e) => e.id), [1, 2, 3])
})

test('carga un perfil existente', () => {
  const formulario = perfilAFormulario({
    id: 4, code: 'LIP', name: 'Perfil lipídico', price: '250', status: false,
    tests: [{ testId: 1, test: ESTUDIOS[0] }, { testId: 2, test: ESTUDIOS[1] }],
  })
  assert.deepEqual(formulario, { code: 'LIP', name: 'Perfil lipídico', status: false, testIds: [1, 2], price: '$250.00' })
})
