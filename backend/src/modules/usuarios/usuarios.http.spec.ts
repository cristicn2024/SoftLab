import type { INestApplication } from '@nestjs/common';
import { Controller, Get } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../configurar-app';
import { CLAVE_DE_PRUEBA, escenarioBase, FakeUsuariosRepository } from './dominio/usuarios.escenarios';
import { UsuariosModule } from './usuarios.module';
import { USUARIOS_REPOSITORY } from './usuarios.tokens';

const ADMIN = { 'x-tenant-id': '1', 'x-user-role': 'Administradora', 'x-user-name': 'Laura%20M%C3%A9ndez', 'x-user-id': '1' };

/** Ruta cualquiera del sistema para comprobar que el bloqueo aplica en todas. */
@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

describe('API de usuarios (HU 7.6)', () => {
  let app: INestApplication;
  let repositorio: FakeUsuariosRepository;

  beforeEach(async () => {
    repositorio = escenarioBase();
    const modulo = await Test.createTestingModule({ imports: [UsuariosModule], controllers: [PingController] })
      .overrideProvider(USUARIOS_REPOSITORY)
      .useValue(repositorio)
      .compile();
    app = modulo.createNestApplication();
    configurarApp(app as never);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('solo el administrador puede ver y desactivar cuentas', async () => {
    const server = app.getHttpServer();
    const recepcion = { ...ADMIN, 'x-user-role': 'receptionist', 'x-user-id': '2' };
    expect((await request(server).get('/api/users').set(recepcion)).status).toBe(403);
    expect((await request(server).post('/api/users/3/deactivate').set(recepcion).send({ reason: 'x' })).status).toBe(403);

    const lista = await request(server).get('/api/users').set(ADMIN);
    expect(lista.status).toBe(200);
    expect(lista.body.activos).toBe(3);
  });

  it('CA 1: desactivar bloquea el inicio de sesión y la sesión abierta de inmediato', async () => {
    const server = app.getHttpServer();
    const login = { usuario: 'pablo.rios', clave: CLAVE_DE_PRUEBA };
    expect((await request(server).post('/api/auth/login').set({ 'x-tenant-id': '1' }).send(login)).status).toBe(200);
    const sesionDePablo = { 'x-tenant-id': '1', 'x-user-id': '3', 'x-user-role': 'receptionist' };
    expect((await request(server).get('/api/ping').set(sesionDePablo)).status).toBe(200);

    const respuesta = await request(server)
      .post('/api/users/3/deactivate')
      .set(ADMIN)
      .send({ reason: 'Dejó de laborar en el laboratorio' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.isActive).toBe(false);
    expect(respuesta.body.accionesRegistradas).toBe(1284);

    const bloqueado = await request(server).post('/api/auth/login').set({ 'x-tenant-id': '1' }).send(login);
    expect(bloqueado.status).toBe(403);
    expect(bloqueado.body.error.tipo).toBe('CuentaDesactivadaError');

    const sesionCortada = await request(server).get('/api/ping').set(sesionDePablo);
    expect(sesionCortada.status).toBe(403);
    expect(sesionCortada.body.error.tipo).toBe('CuentaDesactivadaError');
  });

  it('valida motivo y reglas de negocio', async () => {
    const server = app.getHttpServer();
    expect((await request(server).post('/api/users/3/deactivate').set(ADMIN).send({})).status).toBe(400);
    expect((await request(server).post('/api/users/3/deactivate').set(ADMIN).send({ reason: '  ' })).status).toBe(422);
    expect((await request(server).post('/api/users/1/deactivate').set(ADMIN).send({ reason: 'x' })).status).toBe(409);
    expect((await request(server).post('/api/users/99/deactivate').set(ADMIN).send({ reason: 'x' })).status).toBe(404);
    expect((await request(server).post('/api/users/abc/deactivate').set(ADMIN).send({ reason: 'x' })).status).toBe(400);
  });

  it('rechaza credenciales incorrectas con un mensaje genérico', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set({ 'x-tenant-id': '1' })
      .send({ usuario: 'pablo.rios', clave: 'incorrecta' });
    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.mensaje).toBe('Usuario o contraseña incorrectos');
  });

  describe('alta de usuarios (HU 7.2)', () => {
    const NUEVO = { nombre: 'Mariana Torres Soto', usuario: 'mariana.torres', clave: 'Lab2026Segura', roleId: 6, branchId: 10 };

    it('el administrador crea la cuenta con el rol elegido y esa cuenta ya puede entrar', async () => {
      const server = app.getHttpServer();
      const creada = await request(server).post('/api/users').set(ADMIN).send(NUEVO);
      expect(creada.status).toBe(201);
      expect(creada.body).toMatchObject({ username: 'mariana.torres', roleName: 'Cajero', branchName: 'Clínica Central', isActive: true });
      expect(creada.body.passwordHash).toBeUndefined();

      const sesion = await request(server)
        .post('/api/auth/login')
        .set({ 'x-tenant-id': '1' })
        .send({ usuario: 'mariana.torres', clave: NUEVO.clave });
      expect(sesion.status).toBe(200);
      expect(sesion.body.nombre).toBe('Mariana Torres Soto');
    });

    it('solo el administrador puede crear cuentas', async () => {
      const recepcion = { ...ADMIN, 'x-user-role': 'receptionist', 'x-user-id': '2' };
      const respuesta = await request(app.getHttpServer()).post('/api/users').set(recepcion).send(NUEVO);
      expect(respuesta.status).toBe(403);
    });

    it('rechaza usuarios repetidos con 409 y datos inválidos con 422', async () => {
      const server = app.getHttpServer();
      expect((await request(server).post('/api/users').set(ADMIN).send(NUEVO)).status).toBe(201);
      const repetido = await request(server).post('/api/users').set(ADMIN).send(NUEVO);
      expect(repetido.status).toBe(409);
      expect(repetido.body.error.mensaje).toBe('Ya existe una cuenta con ese usuario');

      const corta = await request(server).post('/api/users').set(ADMIN).send({ ...NUEVO, usuario: 'otra.cuenta', clave: 'corta' });
      expect(corta.status).toBe(422);
      const sinRol = await request(server).post('/api/users').set(ADMIN).send({ ...NUEVO, usuario: 'otra.cuenta', roleId: 999 });
      expect(sinRol.status).toBe(404);
    });
  });
});
