import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../__tests__/sesion-de-prueba';
import { AuditoriaModule } from './auditoria.module';
import { AUDITORIA_REPOSITORY } from './auditoria.tokens';
import { ANDREA, cobro, FakeAuditoriaRepository, LAURA, modificacion } from './dominio/auditoria.escenarios';

const ADMIN = { 'x-tenant-id': '1', 'x-user-name': encodeURIComponent('Laura Méndez'), 'x-user-role': 'Administradora' };

describe('API de la bitácora de auditoría (HU 7.4)', () => {
  let app: INestApplication;
  let repositorio: FakeAuditoriaRepository;

  beforeEach(async () => {
    repositorio = new FakeAuditoriaRepository();
    repositorio.registrar(1, LAURA, cobro(10, '250.00'), new Date('2026-11-25T15:00:00.000Z'));
    repositorio.registrar(1, ANDREA, modificacion(11, 501, '95', '130'), new Date('2026-11-25T16:30:00.000Z'));
    repositorio.registrar(2, LAURA, cobro(90, '10.00'), new Date('2026-11-25T16:40:00.000Z'));

    const modulo = await Test.createTestingModule({ imports: [AuditoriaModule] })
      .overrideProvider(AUDITORIA_REPOSITORY)
      .useValue(repositorio)
      .compile();
    app = modulo.createNestApplication();
    configurarApp(app as never);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('exige el encabezado x-tenant-id', async () => {
    const res = await request(app.getHttpServer()).get('/api/auditoria');
    expect(res.status).toBe(400);
  });

  it('solo el administrador consulta la bitácora', async () => {
    const res = await request(app.getHttpServer()).get('/api/auditoria').set('x-tenant-id', '1').set('x-user-role', 'chemist');
    expect(res.status).toBe(403);
    expect(res.body.error.tipo).toBe('BitacoraSoloAdministradorError');
  });

  it('lista usuario, hora exacta, sucursal y qué cambió, solo del laboratorio', async () => {
    const res = await request(app.getHttpServer()).get('/api/auditoria').set(ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    const [modificado] = res.body.registros;
    expect(modificado).toMatchObject({
      usuario: 'Andrea Ruiz',
      sucursal: 'Clínica Norte',
      modulo: 'resultados',
      accion: 'Modificó resultado',
      fecha: '2026-11-25T16:30:00.000Z',
    });
    expect(modificado.cambios).toContainEqual({ campo: 'valor', antes: '95', despues: '130' });
  });

  it('filtra por módulo y orden', async () => {
    const res = await request(app.getHttpServer()).get('/api/auditoria?modulo=cobro&orden=10').set(ADMIN);
    expect(res.body.total).toBe(1);
    expect(res.body.registros[0].folio).toBe('SL-10');
  });

  it('responde 422 con un filtro inválido', async () => {
    const res = await request(app.getHttpServer()).get('/api/auditoria?desde=ayer').set(ADMIN);
    expect(res.status).toBe(422);
    expect(res.body.error.tipo).toBe('FiltroAuditoriaInvalidoError');
  });

  it('verifica la integridad de la cadena', async () => {
    const integra = await request(app.getHttpServer()).get('/api/auditoria/integridad').set(ADMIN);
    expect(integra.status).toBe(200);
    expect(integra.body).toMatchObject({ integra: true, totalRegistros: 2, protegidaEnBaseDeDatos: true });

    repositorio.registros[0].despues = JSON.stringify({ pagado: '0.00' });
    const alterada = await request(app.getHttpServer()).get('/api/auditoria/integridad').set(ADMIN);
    expect(alterada.body.integra).toBe(false);
    expect(alterada.body.problema.secuencia).toBe(1);
  });

  it('CA2: no existe forma de borrar ni modificar registros desde la API', async () => {
    const servidor = app.getHttpServer();
    expect((await request(servidor).delete('/api/auditoria/1').set(ADMIN)).status).toBe(404);
    expect((await request(servidor).delete('/api/auditoria').set(ADMIN)).status).toBe(404);
    expect((await request(servidor).put('/api/auditoria/1').set(ADMIN).send({ resumen: 'x' })).status).toBe(404);
    expect((await request(servidor).patch('/api/auditoria/1').set(ADMIN).send({ resumen: 'x' })).status).toBe(404);
    expect((await request(servidor).post('/api/auditoria').set(ADMIN).send({ resumen: 'x' })).status).toBe(404);
    expect(repositorio.registros).toHaveLength(3);
  });
});
