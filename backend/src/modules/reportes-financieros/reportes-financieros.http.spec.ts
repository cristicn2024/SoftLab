import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../__tests__/sesion-de-prueba';
import { escenarioDeVentas } from './dominio/reportes-financieros.escenarios';
import type { ReporteFinanciero } from './dominio/reportes-financieros.types';
import { ExportadorReporteFinanciero } from './infra/exportador-reporte';
import { ReportesFinancierosModule } from './reportes-financieros.module';
import { EXPORTADOR_REPORTE, REPORTES_FINANCIEROS_REPOSITORY } from './reportes-financieros.tokens';

const ADMIN = { 'x-tenant-id': '1', 'x-user-role': 'admin' };
const QUERY = 'from=2026-01-01&to=2026-02-28&granularity=monthly';

/** El Excel se genera de verdad; el PDF se sustituye para no abrir Chrome en la prueba. */
class ExportadorDePrueba extends ExportadorReporteFinanciero {
  override async pdf(reporte: ReporteFinanciero) {
    return Buffer.from(`%PDF-prueba ${reporte.resumen.ingresos}`);
  }
}

describe('API de reportes financieros (HU 9.1)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const modulo = await Test.createTestingModule({ imports: [ReportesFinancierosModule] })
      .overrideProvider(REPORTES_FINANCIEROS_REPOSITORY)
      .useValue(escenarioDeVentas())
      .overrideProvider(EXPORTADOR_REPORTE)
      .useValue(new ExportadorDePrueba())
      .compile();
    app = modulo.createNestApplication();
    configurarApp(app as never);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('solo administración consulta los reportes', async () => {
    const server = app.getHttpServer();
    expect((await request(server).get(`/api/reports/finance?${QUERY}`).set({ 'x-tenant-id': '1' })).status).toBe(403);
    expect((await request(server).get(`/api/reports/finance?${QUERY}`).set({ ...ADMIN, 'x-user-role': 'chemist' })).status).toBe(403);
  });

  it('CA 1 y 2: devuelve la serie y el desglose por método con los filtros aplicados', async () => {
    const respuesta = await request(app.getHttpServer()).get(`/api/reports/finance?${QUERY}&branchId=10&method=cash`).set(ADMIN);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.filtros.sucursal).toBe('Clínica Central');
    expect(respuesta.body.resumen.ingresos).toBe(800);
    expect(respuesta.body.serie.map((punto: { ingresos: number }) => punto.ingresos)).toEqual([800, 0]);
    expect(respuesta.body.metodos).toHaveLength(1);
  });

  it('valida los filtros', async () => {
    const server = app.getHttpServer();
    expect((await request(server).get('/api/reports/finance?from=2026-01-01&to=2026-02-28&granularity=hourly').set(ADMIN)).status).toBe(400);
    expect((await request(server).get(`/api/reports/finance?${QUERY}&method=cheque`).set(ADMIN)).status).toBe(400);
    expect((await request(server).get('/api/reports/finance?from=2026-03-01&to=2026-01-01&granularity=monthly').set(ADMIN)).status).toBe(422);
  });

  it('CA 2: exporta la tabla a Excel y a PDF', async () => {
    const server = app.getHttpServer();
    const excel = await request(server)
      .get(`/api/reports/finance/export?${QUERY}&format=xlsx`)
      .set(ADMIN)
      .buffer(true)
      .parse((res, listo) => {
        const partes: Buffer[] = [];
        res.on('data', (parte: Buffer) => partes.push(parte));
        res.on('end', () => listo(null, Buffer.concat(partes)));
      });
    expect(excel.status).toBe(200);
    expect(excel.headers['content-type']).toContain('spreadsheetml');
    expect(excel.headers['content-disposition']).toContain('ingresos-2026-01-01-a-2026-02-28.xlsx');
    expect((excel.body as Buffer).subarray(0, 2).toString()).toBe('PK');

    const pdf = await request(server).get(`/api/reports/finance/export?${QUERY}&format=pdf`).set(ADMIN);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');

    expect((await request(server).get(`/api/reports/finance/export?${QUERY}&format=doc`).set(ADMIN)).status).toBe(400);
  });

  it('CP-9.1-N: un periodo sin cobros se exporta como «sin movimientos», no como caída del 100%', async () => {
    const respuesta = await request(app.getHttpServer())
      .get('/api/reports/finance?from=2027-03-01&to=2027-03-31&granularity=monthly')
      .set(ADMIN);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.resumen.ingresos).toBe(0);
    const html = new ExportadorDePrueba().html(respuesta.body);
    expect(html).toContain('Sin movimientos en este periodo');
    expect(html).not.toContain('-100');
  });
});
