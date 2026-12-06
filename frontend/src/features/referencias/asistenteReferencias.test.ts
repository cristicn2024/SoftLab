import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cambiarTipo,
  describirPoblacion,
  problemaDePoblacion,
  problemaDeValores,
  problemaDeVigencia,
  rangosParaEnviar,
  rangoVacio,
  sugerirReferencia,
  type Rango,
} from './asistenteReferencias.ts'

function rango(cambios: Partial<Rango>): Rango {
  return { ...rangoVacio(), unit: 'mg/dL', low: 70, high: 99, display: '70 – 99 mg/dL', method: 'Glucosa oxidasa', ...cambios }
}

test('un rango de todas las edades es una población válida', () => {
  assert.equal(problemaDePoblacion([rangoVacio()]), '')
  assert.equal(problemaDePoblacion([]), 'Agrega al menos un rango.')
})

test('las edades deben cubrir desde 0 hasta sin límite sin huecos ni traslapes', () => {
  assert.equal(problemaDePoblacion([rango({ minAge: 0, maxAge: 18 }), rango({ minAge: 18, maxAge: null })]), '')
  assert.match(problemaDePoblacion([rango({ minAge: 0, maxAge: 18 }), rango({ minAge: 20, maxAge: null })]), /huecos o traslapes de edad/)
  assert.match(problemaDePoblacion([rango({ minAge: 0, maxAge: 18 })]), /desde 0 hasta sin límite/)
  assert.match(problemaDePoblacion([rango({ minAge: 5, maxAge: null })]), /desde 0 hasta sin límite/)
  assert.equal(problemaDePoblacion([rango({ minAge: 10, maxAge: 5 })]), 'La edad final debe ser mayor que la inicial.')
  assert.equal(problemaDePoblacion([rango({ minAge: null })]), 'Escribe la edad inicial (0 para desde el nacimiento).')
  assert.equal(
    problemaDePoblacion([rango({}), rango({ minAge: 3, maxAge: 1 })]),
    'Rango 2: La edad final debe ser mayor que la inicial.',
  )
})

test('cada sexo y condición forma su propio grupo', () => {
  assert.equal(problemaDePoblacion([rango({ gender: 'F' }), rango({ gender: 'M' })]), '')
  assert.equal(problemaDePoblacion([rango({ gender: null }), rango({ gender: 'M' })]), 'No combines "Todos" con un sexo específico para la misma condición.')
  assert.equal(problemaDePoblacion([rango({ gender: 'F', ageUnit: 'years' }), rango({ gender: 'F', ageUnit: 'months', minAge: 0 })]).startsWith('Usa la misma unidad'), true)
})

test('las semanas requieren condición y no pueden dejar huecos', () => {
  assert.equal(problemaDePoblacion([rango({ minWeeks: 0, maxWeeks: 14 })]), 'Las semanas requieren una condición especial (por ejemplo, embarazo).')
  assert.match(problemaDePoblacion([rango({ minWeeks: 0, maxWeeks: null })]), /^Escribe la semana inicial y la final/)
  assert.match(problemaDePoblacion([rango({ condition: 'jjj', minWeeks: 0, maxWeeks: 0 })]), /^La semana final debe ser mayor que la inicial .* deja ambas vacías\.$/)
  assert.equal(
    problemaDePoblacion([
      rango({}),
      rango({ condition: 'Embarazo', minWeeks: 0, maxWeeks: 14 }),
      rango({ condition: 'embarazo', minWeeks: 14, maxWeeks: 42 }),
    ]),
    '',
  )
  assert.equal(
    problemaDePoblacion([rango({ condition: 'embarazo', minWeeks: 0, maxWeeks: 14 }), rango({ condition: 'embarazo', minWeeks: 20, maxWeeks: 42 })]),
    'Hay huecos o traslapes entre las semanas.',
  )
})

test('valida los valores según el tipo', () => {
  assert.equal(problemaDeValores([rango({})]), '')
  assert.equal(problemaDeValores([rango({ unit: ' ' })]), 'Escribe la unidad de medida.')
  assert.equal(problemaDeValores([rango({ high: null })]), 'Escribe el mínimo y el máximo normales.')
  assert.equal(problemaDeValores([rango({ low: 100 })]), 'El mínimo no puede ser mayor que el máximo.')
  assert.equal(problemaDeValores([rango({ criticalLow: 70 })]), 'El crítico bajo debe ser menor que el mínimo.')
  assert.equal(problemaDeValores([rango({ criticalHigh: 99 })]), 'El crítico alto debe ser mayor que el máximo.')
  assert.equal(problemaDeValores([rango({ display: '' })]), 'Escribe la referencia visible que se imprime en el informe.')
  assert.equal(problemaDeValores([rango({ method: '' })]), 'Escribe el reactivo o método.')
  const cualitativo = cambiarTipo(rango({}), 'qualitative')
  assert.equal(cualitativo.low, null)
  assert.equal(problemaDeValores([cualitativo]), 'Escribe el resultado esperado.')
  assert.equal(problemaDeValores([{ ...cualitativo, expected: 'Negativo' }]), '')
  assert.equal(problemaDeValores([cambiarTipo(rango({}), 'text')]), '')
})

test('la vigencia debe ser ahora o futura y posterior a la versión actual', () => {
  const ahora = new Date(2026, 11, 5, 12, 0)
  assert.equal(problemaDeVigencia('', null, ahora), '')
  assert.equal(problemaDeVigencia('2026-12-05T11:00', null, ahora), 'La nueva versión debe comenzar ahora o en el futuro.')
  assert.equal(problemaDeVigencia('2026-12-06T08:00', null, ahora), '')
  assert.equal(problemaDeVigencia('2026-12-06T08:00', new Date(2026, 11, 7).toISOString(), ahora), 'La vigencia debe ser posterior a la última versión.')
  assert.match(problemaDeVigencia('', new Date(2026, 11, 7).toISOString(), ahora), /programada a futuro/)
})

test('describe la población y sugiere la referencia visible', () => {
  assert.equal(describirPoblacion(rangoVacio()), 'Todos · Todas las edades')
  assert.equal(describirPoblacion(rango({ gender: 'F', minAge: 18 })), 'Femenino · 18 años o más')
  assert.equal(describirPoblacion(rango({ gender: 'M', minAge: 0, maxAge: 12, ageUnit: 'months' })), 'Masculino · 0 a 12 meses')
  assert.equal(describirPoblacion(rango({ condition: 'embarazo', minWeeks: 0, maxWeeks: 14 })), 'Todos · Todas las edades · embarazo, semanas 0 a 14')
  assert.equal(sugerirReferencia(rango({})), '70 – 99 mg/dL')
  assert.equal(sugerirReferencia(cambiarTipo(rango({}), 'text')), '')
})

test('prepara los rangos como los espera el servidor', () => {
  const [enviado] = rangosParaEnviar([rango({ method: ' Método ', condition: ' embarazo ', expected: 'x' })])
  assert.equal(enviado.method, 'Método')
  assert.equal(enviado.condition, 'embarazo')
  assert.equal(enviado.expected, null)
})
