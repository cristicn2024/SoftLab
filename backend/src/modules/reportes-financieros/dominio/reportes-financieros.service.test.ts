import test from 'node:test';
import assert from 'node:assert/strict';
import { FechaInvalidaError, RangoInvalidoError, RangoMuyLargoError, SucursalNoEncontradaError } from './reportes-financieros.errors';
import { escenarioDeVentas } from './reportes-financieros.escenarios';
import { mismoRangoAnioAnterior, periodosVacios, rangoDeConsulta } from './reportes-financieros.rules';
import { ReportesFinancierosService } from './reportes-financieros.service';
import type { ConsultaFinanciera } from './reportes-financieros.types';

const AHORA = new Date(2026, 10, 30, 12);
const BASE: ConsultaFinanciera = { tenantId: 1, from: '2026-01-01', to: '2026-02-28', granularity: 'monthly' };

function servicio() {
  return new ReportesFinancierosService(escenarioDeVentas());
}

test('CA 2: desglosa ingresos por método sin contar pagos cancelados', async () => {
  const reporte = await servicio().generar(BASE, AHORA);
  assert.equal(reporte.resumen.ingresos, 1750);
  assert.equal(reporte.resumen.ordenes, 3);
  assert.equal(reporte.resumen.ticketPromedio, 583.33);

  const porMetodo = Object.fromEntries(reporte.metodos.map((fila) => [fila.method, fila]));
  assert.deepEqual(
    { ingresos: porMetodo.cash.ingresos, ordenes: porMetodo.cash.ordenes, porcentaje: porMetodo.cash.porcentaje },
    { ingresos: 800, ordenes: 2, porcentaje: 45.7 },
  );
  assert.equal(porMetodo.card.ingresos, 700);
  assert.equal(porMetodo.transfer.ingresos, 250);
  assert.deepEqual(reporte.total, { ordenes: 3, ingresos: 1750, porcentaje: 100 });
});

test('CA 1: la serie mensual agrupa por mes y rellena los meses sin ventas', async () => {
  const reporte = await servicio().generar({ ...BASE, to: '2026-03-31' }, AHORA);
  assert.deepEqual(
    reporte.serie.map((punto) => [punto.etiqueta, punto.ingresos]),
    [
      ['Ene', 1500],
      ['Feb', 250],
      ['Mar', 0],
    ],
  );
});

test('CA 1: también hay vista diaria, semanal y anual', async () => {
  const diaria = await servicio().generar({ ...BASE, to: '2026-01-31', granularity: 'daily' }, AHORA);
  assert.equal(diaria.serie.length, 31);
  assert.equal(diaria.serie[4].ingresos, 500);
  assert.equal(diaria.serie[4].etiqueta, '05 ene');

  const semanal = await servicio().generar({ ...BASE, granularity: 'weekly' }, AHORA);
  assert.equal(semanal.serie[0].clave, '2025-12-29');
  assert.equal(semanal.serie.reduce((suma, punto) => suma + punto.ingresos, 0), 1750);

  const anual = await servicio().generar({ ...BASE, from: '2025-01-01', to: '2026-12-31', granularity: 'annual' }, AHORA);
  assert.deepEqual(
    anual.serie.map((punto) => [punto.etiqueta, punto.ingresos]),
    [
      ['2025', 800],
      ['2026', 1750],
    ],
  );
});

test('filtra por sucursal y por método de pago', async () => {
  const norte = await servicio().generar({ ...BASE, branchId: 20 }, AHORA);
  assert.equal(norte.filtros.sucursal, 'Clínica Norte');
  assert.equal(norte.resumen.ingresos, 250);

  const tarjeta = await servicio().generar({ ...BASE, method: 'card' }, AHORA);
  assert.equal(tarjeta.resumen.ingresos, 700);
  assert.equal(tarjeta.metodos.length, 1);
  assert.equal(tarjeta.filtros.metodo, 'Tarjeta');

  await assert.rejects(servicio().generar({ ...BASE, branchId: 99 }, AHORA), SucursalNoEncontradaError);
});

test('saldo por cobrar ignora órdenes canceladas y compara con el año anterior', async () => {
  const reporte = await servicio().generar({ ...BASE, from: '2026-01-01', to: '2026-01-31' }, AHORA);
  assert.equal(reporte.resumen.saldoPorCobrar, 0);
  assert.equal(reporte.resumen.ingresosAnioAnterior, 800);
  assert.equal(reporte.resumen.variacion, 87.5);

  const febrero = await servicio().generar({ ...BASE, from: '2026-02-01', to: '2026-02-28' }, AHORA);
  assert.equal(febrero.resumen.saldoPorCobrar, 150);
  assert.equal(febrero.resumen.ordenesConSaldo, 1);
  assert.equal(febrero.resumen.variacion, null);
});

test('valida las fechas del rango', async () => {
  await assert.rejects(servicio().generar({ ...BASE, from: '2026-03-01', to: '2026-01-01' }, AHORA), RangoInvalidoError);
  await assert.rejects(servicio().generar({ ...BASE, from: '2026-02-30' }, AHORA), FechaInvalidaError);
  await assert.rejects(servicio().generar({ ...BASE, to: '2026-12-31', granularity: 'daily' }, AHORA), RangoMuyLargoError);
});

test('reglas: rango inclusivo, año anterior y periodos de varios años', () => {
  const { inicio, fin } = rangoDeConsulta('2024-02-29', '2024-03-01', 'daily');
  assert.equal(fin.getDate(), 2);
  assert.equal(mismoRangoAnioAnterior(inicio, fin).inicio.getDate(), 28);
  const meses = periodosVacios(new Date(2025, 11, 1), new Date(2026, 1, 1), 'monthly');
  assert.deepEqual(meses.map((punto) => punto.etiqueta), ['Dic 25', 'Ene 26']);
});
