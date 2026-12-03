import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../__tests__/sesion-de-prueba';
import { verificarClave } from '../../auth/claves';
import { escenarioBase, FakeUsuariosRepository } from './dominio/usuarios.escenarios';
import { UsuariosModule } from './usuarios.module';
import { USUARIOS_REPOSITORY } from './usuarios.tokens';

const ADMIN = { 'x-tenant-id': '1', 'x-user-role': 'Administradora', 'x-user-name': 'Laura%20M%C3%A9ndez', 'x-user-id': '1' };

describe('API de usuarios (HU 7.6)', () => {
  let app: INestApplication;
  let repositorio: FakeUsuariosRepository;

  beforeEach(async () => {
    repositorio = escenarioBase();
    const modulo = await Test.createTestingModule({ imports: [UsuariosModule] })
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

  it('CA 1: desactivar deja la cuenta inactiva (el SesionGuard de la HU 7.5 corta sus sesiones)', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/api/users/3/deactivate')
      .set(ADMIN)
      .send({ reason: 'Dejó de laborar en el laboratorio' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.isActive).toBe(false);
    expect(respuesta.body.accionesRegistradas).toBe(1284);
    expect(repositorio.cuentas.find((cuenta) => cuenta.id === 3)?.isActive).toBe(false);
  });

  it('valida motivo y reglas de negocio', async () => {
    const server = app.getHttpServer();
    expect((await request(server).post('/api/users/3/deactivate').set(ADMIN).send({})).status).toBe(400);
    expect((await request(server).post('/api/users/3/deactivate').set(ADMIN).send({ reason: '  ' })).status).toBe(422);
    expect((await request(server).post('/api/users/1/deactivate').set(ADMIN).send({ reason: 'x' })).status).toBe(409);
    expect((await request(server).post('/api/users/99/deactivate').set(ADMIN).send({ reason: 'x' })).status).toBe(404);
    expect((await request(server).post('/api/users/abc/deactivate').set(ADMIN).send({ reason: 'x' })).status).toBe(400);
  });

  describe('alta de usuarios (HU 7.2)', () => {
    const NUEVO = { nombre: 'Mariana Torres Soto', usuario: 'mariana.torres', clave: 'Lab2026Segura', roleId: 6, branchId: 10 };

    it('el administrador crea la cuenta con el rol elegido y esa cuenta ya puede entrar', async () => {
      const server = app.getHttpServer();
      const creada = await request(server).post('/api/users').set(ADMIN).send(NUEVO);
      expect(creada.status).toBe(201);
      expect(creada.body).toMatchObject({ username: 'mariana.torres', roleName: 'Cajero', branchName: 'Clínica Central', isActive: true });
      expect(creada.body.passwordHash).toBeUndefined();

      // El inicio de sesión de la HU 7.5 acepta el hash con el que se guardó la cuenta.
      const guardada = repositorio.cuentas.at(-1)!;
      expect(await verificarClave(NUEVO.clave, guardada.passwordHash)).toBe(true);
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
