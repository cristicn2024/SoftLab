import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { hashClave } from '../../auth/claves';
import { configurarApp } from '../../configurar-app';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizarNombre } from '../roles/dominio/roles.rules';

/**
 * Casos del plan de pruebas del Sprint 4 para la HU 7.2:
 * - CP-7.2-H (camino feliz)
 * - CP-7.2-N (caso negativo)
 *
 * Fuente: Plan de pruebas - Sprint 4 (SoftLab), sección 6.
 * Ejecuta contra la aplicación NestJS real (AppModule + AuthModule + SesionGuard)
 * y la base de datos MySQL real en Docker mediante un laboratorio QA aislado.
 */

const CLAVE_ADMIN = 'AdminPlan72!';
const CLAVE_RECEPCION = 'Recep2026Segura!';

function extraerCookies(setCookieHeader: string[] | string | undefined): string {
  if (!setCookieHeader) return '';
  const lista = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return lista.map((cookie) => cookie.split(';')[0]).join('; ');
}

describe('Plan de pruebas Sprint 4 · HU 7.2 (backend + MySQL real)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let tenantId: number;
  let subdomain: string;
  let sucursalCentroId: number;
  let sucursalNorteId: number;
  let rolAdminCompletoId: number;
  let rolSoloAdminId: number;
  let rolRecepcionistaId: number;
  let adminEmail: string;
  let adminSoloEmail: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    configurarApp(app as never);
    await app.init();
    prisma = app.get(PrismaService);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    subdomain = `qa72-${sufijo}`.slice(0, 40);

    const tenant = await prisma.tenant.create({
      data: { name: `Lab QA HU72 ${sufijo}`, subdomain },
    });
    tenantId = tenant.id;

    const centro = await prisma.branch.create({
      data: { tenantId, name: 'Matriz Centro' },
    });
    const norte = await prisma.branch.create({
      data: { tenantId, name: 'Sucursal Norte' },
    });
    sucursalCentroId = centro.id;
    sucursalNorteId = norte.id;

    const rolAdminCompleto = await prisma.role.create({
      data: {
        tenantId,
        name: 'Administradora',
        normalizedName: normalizarNombre('Administradora'),
        isSystem: true,
        permissions: {
          create: [
            { permissionKey: 'administracion.usuarios_roles' },
            { permissionKey: 'recepcion.pacientes_ordenes' },
          ],
        },
      },
    });
    rolAdminCompletoId = rolAdminCompleto.id;

    const rolSoloAdmin = await prisma.role.create({
      data: {
        tenantId,
        name: 'Admin Puro',
        normalizedName: normalizarNombre('Admin Puro'),
        permissions: {
          create: [{ permissionKey: 'administracion.usuarios_roles' }],
        },
      },
    });
    rolSoloAdminId = rolSoloAdmin.id;

    const rolRecepcionista = await prisma.role.create({
      data: {
        tenantId,
        name: 'Recepcionista',
        normalizedName: normalizarNombre('Recepcionista'),
        permissions: {
          create: [{ permissionKey: 'recepcion.pacientes_ordenes' }],
        },
      },
    });
    rolRecepcionistaId = rolRecepcionista.id;

    const passwordHash = await hashClave(CLAVE_ADMIN);
    adminEmail = `admin.${sufijo}@${subdomain}.demo`;
    await prisma.user.create({
      data: {
        tenantId,
        branchId: null,
        fullName: 'Administrador QA',
        email: adminEmail,
        passwordHash,
        role: 'admin',
        roleId: rolAdminCompletoId,
      },
    });

    adminSoloEmail = `admin.puro.${sufijo}@${subdomain}.demo`;
    await prisma.user.create({
      data: {
        tenantId,
        branchId: null,
        fullName: 'Admin Sin Recepcion',
        email: adminSoloEmail,
        passwordHash,
        role: 'admin',
        roleId: rolSoloAdminId,
      },
    });
  });

  afterEach(async () => {
    if (!tenantId) return;
    await prisma.authSession.deleteMany({ where: { user: { tenantId } } });
    await prisma.userStatusLog.deleteMany({ where: { tenantId } });
    await prisma.user.deleteMany({ where: { tenantId } });
    await prisma.roleAudit.deleteMany({ where: { tenantId } });
    await prisma.role.deleteMany({ where: { tenantId } });
    await prisma.branch.deleteMany({ where: { tenantId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
  });

  async function iniciarSesionComo(usuario: string, clave: string, branchId?: number): Promise<string> {
    const server = app.getHttpServer();
    const resLogin = await request(server)
      .post('/api/auth/login')
      .send({ usuario, clave })
      .expect(200);
    let cookie = extraerCookies(resLogin.headers['set-cookie']);

    if ('sucursales' in resLogin.body) {
      const elegida = branchId ?? resLogin.body.sucursales[0].id;
      const resSucursal = await request(server)
        .post('/api/auth/sucursal')
        .set('Cookie', cookie)
        .send({ sucursalId: elegida })
        .expect(200);
      cookie = extraerCookies(resSucursal.headers['set-cookie']);
    }
    return cookie;
  }

  it('CP-7.2-H · administrador crea "recepcion1" con rol "Recepcionista", persiste en MySQL y limita acceso por permisos', async () => {
    const server = app.getHttpServer();

    // Precondición: sesión iniciada como Administrador y existe el rol "Recepcionista".
    const cookieAdmin = await iniciarSesionComo(adminEmail, CLAVE_ADMIN, sucursalCentroId);

    const rolesRes = await request(server).get('/api/roles').set('Cookie', cookieAdmin).expect(200);
    expect(rolesRes.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: rolRecepcionistaId,
          name: 'Recepcionista',
          permissions: ['recepcion.pacientes_ordenes'],
        }),
      ]),
    );

    // Paso 2 y 3: crear usuario "recepcion1" con rol "Recepcionista".
    const creada = await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Uno',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        roleId: rolRecepcionistaId,
        branchId: sucursalCentroId,
      })
      .expect(201);

    expect(creada.body).toMatchObject({
      fullName: 'Recepción Uno',
      username: 'recepcion1',
      email: `recepcion1@${subdomain}.demo`,
      role: 'receptionist',
      roleName: 'Recepcionista',
      branchName: 'Matriz Centro',
      isActive: true,
    });

    // Verificar persistencia real en MySQL.
    const enBd = await prisma.user.findUnique({
      where: { email: `recepcion1@${subdomain}.demo` },
      include: { assignedRole: { include: { permissions: true } } },
    });
    expect(enBd).not.toBeNull();
    expect(enBd?.roleId).toBe(rolRecepcionistaId);
    expect(enBd?.branchId).toBe(sucursalCentroId);
    expect(enBd?.isActive).toBe(true);
    expect(enBd?.passwordHash).not.toBe(CLAVE_RECEPCION);

    // Paso 4: cerrar sesión del administrador e iniciar sesión con la cuenta creada.
    await request(server).post('/api/auth/logout').set('Cookie', cookieAdmin).expect(204);
    await request(server).get('/api/auth/sesion').set('Cookie', cookieAdmin).expect(401);

    const cookieRecepcion = await iniciarSesionComo(`recepcion1@${subdomain}.demo`, CLAVE_RECEPCION);
    const sesionRes = await request(server).get('/api/auth/sesion').set('Cookie', cookieRecepcion).expect(200);
    expect(sesionRes.body).toMatchObject({
      nombre: 'Recepción Uno',
      nombreRol: 'Recepcionista',
      sucursal: 'Matriz Centro',
      permisos: ['recepcion.pacientes_ordenes'],
    });

    // Resultado esperado: acceso permitido solo al módulo de recepción/cobros, denegado en el resto.
    await request(server).get('/api/patients').set('Cookie', cookieRecepcion).expect(200);
    await request(server).get('/api/cash-cuts/context').set('Cookie', cookieRecepcion).expect(200);
    await request(server).get('/api/users').set('Cookie', cookieRecepcion).expect(403);
    await request(server).get('/api/roles').set('Cookie', cookieRecepcion).expect(403);
    await request(server).get('/api/worklist').set('Cookie', cookieRecepcion).expect(403);
    await request(server).get('/api/reports/finance').set('Cookie', cookieRecepcion).expect(403);
    await request(server).get('/api/templates').set('Cookie', cookieRecepcion).expect(403);
    await request(server).get('/api/accesos/sucursales').set('Cookie', cookieRecepcion).expect(403);
  });

  it('CP-7.2-H (Paso 4 literal) · permite iniciar sesión capturando el usuario "recepcion1" sin dominio', async () => {
    const server = app.getHttpServer();
    const cookieAdmin = await iniciarSesionComo(adminEmail, CLAVE_ADMIN, sucursalCentroId);

    await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Uno',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        roleId: rolRecepcionistaId,
        branchId: sucursalCentroId,
      })
      .expect(201);

    await request(server).post('/api/auth/logout').set('Cookie', cookieAdmin).expect(204);

    // El plan de pruebas indica capturar usuario "recepcion1" e iniciar sesión con "recepcion1".
    const loginLiteral = await request(server)
      .post('/api/auth/login')
      .send({ usuario: 'recepcion1', clave: CLAVE_RECEPCION });

    expect(loginLiteral.status).toBe(200);
    expect(loginLiteral.body.sesion).toMatchObject({
      nombreRol: 'Recepcionista',
      permisos: ['recepcion.pacientes_ordenes'],
    });
  });

  it('CP-7.2-H (Paso 1 y 3 · sucursales) · administrador sin permiso de recepción puede listar todas las sucursales en /api/branches', async () => {
    const server = app.getHttpServer();
    const cookieAdminPuro = await iniciarSesionComo(adminSoloEmail, CLAVE_ADMIN, sucursalCentroId);

    const sucursalesRes = await request(server).get('/api/branches').set('Cookie', cookieAdminPuro);

    expect(sucursalesRes.status).toBe(200);
    expect(sucursalesRes.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: sucursalCentroId, name: 'Matriz Centro' }),
        expect.objectContaining({ id: sucursalNorteId, name: 'Sucursal Norte' }),
      ]),
    );
  });

  it('CP-7.2-N · rechaza rol faltante y usuario duplicado "recepcion1" sin registrar una segunda cuenta', async () => {
    const server = app.getHttpServer();
    const cookieAdmin = await iniciarSesionComo(adminEmail, CLAVE_ADMIN, sucursalCentroId);

    // Precondición: ya existe "recepcion1".
    await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Uno',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        roleId: rolRecepcionistaId,
        branchId: sucursalCentroId,
      })
      .expect(201);

    const antes = await prisma.user.count({ where: { tenantId } });

    // Paso 2a: sin seleccionar rol personalizado -> exige asignar rol obligatorio.
    const sinRol = await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Duplicada',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        branchId: sucursalCentroId,
      })
      .expect(422);
    expect(sinRol.body.error.mensaje).toBe('Selecciona un rol para la cuenta');

    // Paso 2b: con rol seleccionado pero usuario duplicado "recepcion1" -> notifica usuario en uso.
    const duplicado = await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Duplicada',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        roleId: rolRecepcionistaId,
        branchId: sucursalCentroId,
      })
      .expect(409);
    expect(duplicado.body.error.mensaje).toBe('Ya existe una cuenta con ese usuario');

    // Resultado esperado: no se registra el usuario.
    const despues = await prisma.user.count({ where: { tenantId } });
    expect(despues).toBe(antes);
  });

  it('CP-7.2-N (validación simultánea) · al enviar usuario duplicado "recepcion1" sin rol notifica tanto usuario en uso como rol obligatorio', async () => {
    const server = app.getHttpServer();
    const cookieAdmin = await iniciarSesionComo(adminEmail, CLAVE_ADMIN, sucursalCentroId);

    await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Uno',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        roleId: rolRecepcionistaId,
        branchId: sucursalCentroId,
      })
      .expect(201);

    const respuesta = await request(server)
      .post('/api/users')
      .set('Cookie', cookieAdmin)
      .send({
        nombre: 'Recepción Duplicada',
        usuario: 'recepcion1',
        clave: CLAVE_RECEPCION,
        branchId: sucursalCentroId,
      });

    const texto = JSON.stringify(respuesta.body);
    expect(texto).toContain('usuario');
    expect(texto).toContain('rol');
  });
});
