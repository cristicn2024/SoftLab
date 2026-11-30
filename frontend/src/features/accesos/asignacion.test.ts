import test from 'node:test'
import assert from 'node:assert/strict'
import { alternarSucursal, filtrarEmpleados, hayCambios, nombreDeSucursal, seleccionDe } from './asignacion.ts'
import type { Empleado } from './tipos.ts'

const carlos: Empleado = { id: 3, nombre: 'Carlos Ibarra', correo: 'carlos@example.com', rol: 'Recepción', activo: true, principalId: 4, sucursalIds: [4] }
const daniela: Empleado = { id: 5, nombre: 'Daniela Soto', correo: 'daniela@example.com', rol: 'Recepción', activo: true, principalId: null, sucursalIds: [] }

test('la primera sucursal marcada se vuelve principal', () => {
  assert.deepEqual(alternarSucursal({ sucursalIds: [], principalId: null }, 8), { sucursalIds: [8], principalId: 8 })
  assert.deepEqual(alternarSucursal({ sucursalIds: [4], principalId: 4 }, 8), { sucursalIds: [4, 8], principalId: 4 })
})

test('al desmarcar la principal la siguiente ocupa su lugar', () => {
  assert.deepEqual(alternarSucursal({ sucursalIds: [4, 8], principalId: 4 }, 4), { sucursalIds: [8], principalId: 8 })
  assert.deepEqual(alternarSucursal({ sucursalIds: [8], principalId: 8 }, 8), { sucursalIds: [], principalId: null })
})

test('detecta cambios sin importar el orden', () => {
  assert.equal(hayCambios(carlos, seleccionDe(carlos)), false)
  assert.equal(hayCambios({ ...carlos, sucursalIds: [4, 8] }, { sucursalIds: [8, 4], principalId: 4 }), false)
  assert.equal(hayCambios(carlos, { sucursalIds: [4], principalId: 8 }), true)
  assert.equal(hayCambios(carlos, { sucursalIds: [], principalId: null }), true)
})

test('filtra por texto, sucursal o empleados sin acceso', () => {
  const empleados = [carlos, daniela]
  assert.deepEqual(filtrarEmpleados(empleados, 'DANI', 'todas'), [daniela])
  assert.deepEqual(filtrarEmpleados(empleados, 'carlos@', 'todas'), [carlos])
  assert.deepEqual(filtrarEmpleados(empleados, '', '4'), [carlos])
  assert.deepEqual(filtrarEmpleados(empleados, '', 'sin-acceso'), [daniela])
})

test('nombra la sucursal aunque ya no exista en la lista', () => {
  assert.equal(nombreDeSucursal([{ id: 4, name: 'Clínica Central' }], 4), 'Clínica Central')
  assert.equal(nombreDeSucursal([], 9), 'Sucursal 9')
})
