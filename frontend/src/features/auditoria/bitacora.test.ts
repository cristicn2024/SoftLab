import test from 'node:test'
import assert from 'node:assert/strict'
import {
  descripcionDeFiltro,
  detalleDe,
  estadoDeIntegridad,
  etiquetaRol,
  fechaYHora,
  filaDeTabla,
  FILTRO_INICIAL,
  hashCorto,
  horaExacta,
  nombreDeArchivo,
  parametrosDeFiltro,
  rangoDePeriodo,
  textoDeCambio,
  textoDeIntegridad,
  textoDePie,
  textoDeValor,
} from './bitacora.ts'
import type { Integridad, RegistroBitacora } from './tipos.ts'

const INTEGRA: Integridad = {
  integra: true,
  totalRegistros: 12,
  protegidaEnBaseDeDatos: true,
  ultimoHash: 'a'.repeat(60) + 'b1c2',
  problema: null,
  verificadaEn: '2026-11-25T18:00:00.000Z',
}

function registro(cambios: Partial<RegistroBitacora>): RegistroBitacora {
  return {
    id: 1,
    secuencia: 1,
    fecha: new Date(2026, 9, 20, 12, 40, 55, 120).toISOString(),
    usuarioId: 7,
    usuario: 'Hugo Salas',
    cuenta: 'hugo.salas',
    rol: 'chemist',
    sucursal: 'Clínica Central',
    modulo: 'resultados',
    accion: 'Modificó resultado',
    entidad: 'resultado',
    entidadId: 501,
    ordenId: 57,
    folio: 'SL-261020-0057',
    resumen: 'Lípidos · Colesterol HDL: 52 → 50 · Motivo: Repetición de la prueba',
    antes: { estudio: 'Lípidos', parametro: 'Colesterol HDL', valor: '52', bandera: 'Normal' },
    despues: { estudio: 'Lípidos', parametro: 'Colesterol HDL', valor: '50', bandera: 'Normal' },
    cambios: [{ campo: 'valor', antes: '52', despues: '50' }],
    hash: 'f'.repeat(64),
    ...cambios,
  }
}

test('HU 7.4 · fecha y hora al segundo como en el prototipo; milisegundos en el detalle', () => {
  const iso = new Date(2026, 9, 20, 9, 2, 7, 45).toISOString()
  assert.equal(fechaYHora(iso), '20 oct 2026 09:02:07')
  assert.equal(horaExacta(iso), '20 oct 2026 09:02:07.045')
})

test('HU 7.4 CA3 · el detalle de una modificación lleva folio, valor original, nuevo y motivo', () => {
  assert.equal(detalleDe(registro({})), 'SL-261020-0057 · Colesterol HDL 52 → 50 · Repetición de la prueba')
  assert.equal(detalleDe(registro({ resumen: 'Lípidos · Colesterol HDL: 52 → 50' })), 'SL-261020-0057 · Colesterol HDL 52 → 50')
  assert.equal(
    detalleDe(registro({ accion: 'Capturó resultado', antes: null, despues: { parametro: 'Glucosa', valor: '95', bandera: 'Normal' } })),
    'SL-261020-0057 · Glucosa 95',
  )
})

test('HU 7.4 CA1 · el detalle de un cobro lleva monto total y formas de pago', () => {
  const cobro = registro({
    modulo: 'cobro',
    accion: 'Registró cobro',
    antes: { pagado: '0.00', pagosRegistrados: [] },
    despues: {
      pagado: '840.00',
      pagosRegistrados: [
        { metodo: 'cash', monto: '500.00', referencia: null },
        { metodo: 'card', monto: '340.00', referencia: '4321' },
      ],
    },
  })
  assert.equal(detalleDe(cobro), 'SL-261020-0057 · $840.00 · efectivo y tarjeta')

  const cancelado = registro({
    modulo: 'cobro',
    accion: 'Canceló pago',
    antes: { pago: { metodo: 'transfer', monto: '80.00', cancelado: false } },
    despues: { pago: { metodo: 'transfer', monto: '80.00', cancelado: true, motivo: 'Duplicado' } },
  })
  assert.equal(detalleDe(cancelado), 'SL-261020-0057 · Transferencia $80.00 · Duplicado')

  const descuento = registro({
    modulo: 'cobro',
    accion: 'Aplicó descuento',
    antes: { descuentoPorcentaje: 0, pagosRegistrados: [] },
    despues: { descuentoPorcentaje: 10, motivoDescuento: 'Convenio', pagosRegistrados: [] },
  })
  assert.equal(detalleDe(descuento), 'SL-261020-0057 · Descuento 0% → 10% · Convenio')

  const otro = registro({ modulo: 'cobro', accion: 'Actualizó datos de cobro', resumen: 'Factura: XAXX010101000', antes: {}, despues: {} })
  assert.equal(detalleDe(otro), 'SL-261020-0057 · Factura: XAXX010101000')
})

test('HU 7.4 · la fila exportada tiene las mismas columnas que la tabla', () => {
  assert.deepEqual(filaDeTabla(registro({})), [
    '20 oct 2026 12:40:55',
    'hugo.salas',
    'Clínica Central',
    'Modificó resultado',
    'SL-261020-0057 · Colesterol HDL 52 → 50 · Repetición de la prueba',
  ])
  assert.equal(filaDeTabla(registro({ sucursal: null }))[2], 'Sin sucursal')
})

test('HU 7.4 CA3 · describe el valor original y el nuevo', () => {
  assert.equal(textoDeCambio({ campo: 'valor', antes: '95', despues: '130' }), 'Valor: 95 → 130')
  assert.equal(textoDeCambio({ campo: 'valor', antes: null, despues: '95' }), 'Valor: 95')
  assert.equal(textoDeCambio({ campo: 'descuentoPorcentaje', antes: 0, despues: 10 }), 'Descuento: 0% → 10%')
})

test('HU 7.4 · describe pagos, facturas y valores vacíos', () => {
  assert.equal(textoDeValor(null), '—')
  assert.equal(textoDeValor([]), '—')
  assert.equal(textoDeValor({ id: 3, metodo: 'transfer', monto: '80.00', cancelado: true, motivo: 'Duplicado' }), 'Transferencia $80.00 · cancelado: Duplicado')
  assert.equal(textoDeValor({ rfc: 'XAXX010101000', nombre: 'Público' }), 'XAXX010101000')
})

test('HU 7.4 · traduce roles', () => {
  assert.equal(etiquetaRol('admin'), 'Administrador')
  assert.equal(etiquetaRol('chemist'), 'Químico')
  assert.equal(etiquetaRol(null), 'Sin rol')
})

test('HU 7.4 CA2 · explica el estado de integridad', () => {
  assert.equal(estadoDeIntegridad(INTEGRA), 'integra')
  assert.match(textoDeIntegridad(INTEGRA), /12 registros verificados, sin alteraciones/)

  const sinProteccion = { ...INTEGRA, protegidaEnBaseDeDatos: false }
  assert.equal(estadoDeIntegridad(sinProteccion), 'sin-proteccion')
  assert.match(textoDeIntegridad(sinProteccion), /db:proteger-bitacora/)

  const alterada = { ...INTEGRA, integra: false, problema: { secuencia: 4, motivo: 'El registro 4 fue alterado después de guardarse.' } }
  assert.equal(estadoDeIntegridad(alterada), 'alterada')
  assert.equal(textoDeIntegridad(alterada), 'La bitácora fue alterada. El registro 4 fue alterado después de guardarse.')
})

test('HU 7.4 · cada periodo se traduce a fechas', () => {
  const hoy = new Date(2026, 9, 20, 15, 0)
  assert.deepEqual(rangoDePeriodo('hoy', hoy), { desde: '2026-10-20', hasta: '2026-10-20' })
  assert.deepEqual(rangoDePeriodo('semana', hoy), { desde: '2026-10-14', hasta: '2026-10-20' })
  assert.deepEqual(rangoDePeriodo('mes', hoy), { desde: '2026-10-01', hasta: '2026-10-20' })
  assert.deepEqual(rangoDePeriodo('todo', hoy), {})
})

test('HU 7.4 · solo manda los filtros con valor', () => {
  const hoy = new Date(2026, 9, 20)
  assert.deepEqual(parametrosDeFiltro({ ...FILTRO_INICIAL, periodo: 'todo' }, hoy), {})
  assert.deepEqual(parametrosDeFiltro(FILTRO_INICIAL, hoy), { desde: '2026-10-20', hasta: '2026-10-20' })
  assert.deepEqual(
    parametrosDeFiltro({ usuario: 'Laura Méndez', sucursal: 'Clínica Norte', modulo: 'cobro', periodo: 'todo', orden: '5', pagina: 2 }, hoy),
    { usuario: 'Laura Méndez', sucursal: 'Clínica Norte', modulo: 'cobro', orden: '5', pagina: '2' },
  )
})

test('HU 7.4 · textos del pie, del PDF y del archivo', () => {
  assert.equal(textoDePie(6), '6 registros · el historial de cuentas desactivadas se conserva intacto.')
  assert.equal(textoDePie(1), '1 registro · el historial de cuentas desactivadas se conserva intacto.')
  assert.equal(descripcionDeFiltro(FILTRO_INICIAL), 'Usuario: Todos · Sucursal: Todas · Tipo de acción: Cobros y resultados · Periodo: Hoy')
  assert.equal(
    descripcionDeFiltro({ ...FILTRO_INICIAL, usuario: 'Hugo Salas', modulo: 'resultados', periodo: 'todo', orden: '57' }),
    'Usuario: Hugo Salas · Sucursal: Todas · Tipo de acción: Resultados · Periodo: Todo el historial · Orden: 57',
  )
  assert.equal(nombreDeArchivo(new Date(2026, 9, 20)), 'bitacora-auditoria-2026-10-20.pdf')
  assert.equal(hashCorto('0123456789abcdef'), '01234567…cdef')
})
