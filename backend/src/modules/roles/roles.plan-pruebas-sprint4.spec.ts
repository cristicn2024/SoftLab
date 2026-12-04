import type { INestApplication } from '@nestjs/common';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../__tests__/sesion-de-prueba';
import { PrismaService } from '../../prisma/prisma.service';
import { PERMISO_ADMINISTRACION } from './dominio/roles.catalogo';
import type { RolesRepository } from './dominio/roles.repository';
import { normalizarNombre, quitaPermisoAdministracion } from './dominio/roles.rules';
import type {
  ActualizarRolDatos,
  AuditoriaRol,
  CrearRolDatos,
  RolRegistro,
} from './dominio/roles.types';
import { RolesModule } from './roles.module';
import { ROLES_REPOSITORY } from './roles.tokens';

/**
 * Casos del plan de pruebas del Sprint 4 para la HU 7.1:
 * - CP-7.1-H (camino feliz)
 * - CP-7.1-N (caso negativo)
 *
 * Fuente: Plan_de_Pruebas_Sprint4_SoftLab.pdf, sección 6.
 */

const ORDENES = 'recepcion.pacientes_ordenes';
const CAPTURA = 'resultados.captura';
const CATALOGO = 'catalogo.estudios_rangos';

const HEADERS_ADMIN = {
  'x-tenant-id': '1',
  'x-user-name': 'Administrador del plan',
  'x-user-role': 'admin',
};

function sesionDeUsuario(userId: number) {
  return {
    'x-tenant-id': '1',
    'x-user-name': 'Usuario de prueba',
    'x-user-role': 'chemist',
    'x-user-id': String(userId),
  };
}

class RepositorioDelPlan implements RolesRepository {
  roles: RolRegistro[] = [];
  auditoria: AuditoriaRol[] = [];
  asignaciones = new Map<number, number>();
  private siguienteId = 1;

  constructor() {
    this.agregar('Administradora', [PERMISO_ADMINISTRACION], 1);
  }

  agregar(name: string, permissions: string[], users = 0): RolRegistro {
    const rol: RolRegistro = {
      id: this.siguienteId++,
      tenantId: 1,
      name,
      normalizedName: normalizarNombre(name),
      isSystem: false,
      createdAt: new Date('2026-12-03T10:00:00Z'),
      updatedAt: new Date('2026-12-03T10:00:00Z'),
      permissions: permissions.map(permissionKey => ({ permissionKey })),
      _count: { users },
    };
    this.roles.push(rol);
    return rol;
  }

  asignarUsuario(userId: number, roleId: number): void {
    const rol = this.roles.find(item => item.id === roleId);
    if (rol === undefined) throw new Error('Rol inexistente para asignar');
    this.asignaciones.set(userId, roleId);
    rol._count.users += 1;
  }

  async listar(tenantId: number): Promise<RolRegistro[]> {
    return this.roles.filter(rol => rol.tenantId === tenantId);
  }

  async buscar(tenantId: number, id: number): Promise<RolRegistro | null> {
    return this.roles.find(rol => rol.tenantId === tenantId && rol.id === id) ?? null;
  }

  async crear(datos: CrearRolDatos): Promise<RolRegistro> {
    const duplicado = this.roles.some(
      rol => rol.tenantId === datos.tenantId && rol.normalizedName === datos.normalizedName,
    );
    if (duplicado) throw new ConflictException('Ya existe un rol con ese nombre en este laboratorio');

    const rol = this.agregar(datos.name, datos.permissions);
    rol.normalizedName = datos.normalizedName;
    this.auditoria.push({
      id: this.auditoria.length + 1,
      tenantId: datos.tenantId,
      roleId: rol.id,
      userName: datos.userName,
      action: 'create',
      before: null,
      after: { name: rol.name, permissions: datos.permissions.slice().sort() },
      createdAt: new Date('2026-12-03T10:05:00Z'),
    });
    return rol;
  }

  async actualizar(datos: ActualizarRolDatos): Promise<RolRegistro> {
    const rol = this.roles.find(item => item.tenantId === datos.tenantId && item.id === datos.id);
    if (rol === undefined) throw new NotFoundException('Rol no encontrado');

    const duplicado = this.roles.some(
      item =>
        item.tenantId === datos.tenantId &&
        item.id !== datos.id &&
        item.normalizedName === datos.normalizedName,
    );
    if (duplicado) throw new ConflictException('Ya existe un rol con ese nombre en este laboratorio');

    const anteriores = rol.permissions.map(permiso => permiso.permissionKey);
    if (quitaPermisoAdministracion(anteriores, datos.permissions)) {
      const otroAdministrador = this.roles.some(
        item =>
          item.tenantId === datos.tenantId &&
          item.id !== datos.id &&
          item.permissions.some(permiso => permiso.permissionKey === PERMISO_ADMINISTRACION),
      );
      if (!otroAdministrador) {
        throw new ConflictException(
          'El laboratorio debe conservar al menos un rol con permiso de administración de usuarios y roles',
        );
      }
    }

    const antes = { name: rol.name, permissions: anteriores.slice().sort() };
    rol.name = datos.name;
    rol.normalizedName = datos.normalizedName;
    rol.permissions = datos.permissions.map(permissionKey => ({ permissionKey }));
    rol.updatedAt = new Date('2026-12-03T10:10:00Z');
    this.auditoria.push({
      id: this.auditoria.length + 1,
      tenantId: datos.tenantId,
      roleId: rol.id,
      userName: datos.userName,
      action: 'update',
      before: antes,
      after: { name: rol.name, permissions: datos.permissions.slice().sort() },
      createdAt: new Date('2026-12-03T10:10:00Z'),
    });
    return rol;
  }

  async listarAuditoria(tenantId: number): Promise<AuditoriaRol[]> {
    return this.auditoria.filter(item => item.tenantId === tenantId);
  }

  async permisosDeUsuario(
    tenantId: number,
    userId: number,
  ): Promise<{ role: { id: number; name: string } | null; permissions: string[] }> {
    const roleId = this.asignaciones.get(userId);
    const rol = this.roles.find(item => item.tenantId === tenantId && item.id === roleId);
    if (rol === undefined) return { role: null, permissions: [] };
    return {
      role: { id: rol.id, name: rol.name },
      permissions: rol.permissions.map(permiso => permiso.permissionKey).sort(),
    };
  }
}

describe('Plan de pruebas Sprint 4 · HU 7.1', () => {
  let app: INestApplication;
  let repositorio: RepositorioDelPlan;

  beforeEach(async () => {
    repositorio = new RepositorioDelPlan();
    const modulo = await Test.createTestingModule({ imports: [RolesModule] })
      .overrideProvider(ROLES_REPOSITORY)
      .useValue(repositorio)
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    app = modulo.createNestApplication();
    configurarApp(app as never);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('CP-7.1-H · crea "Químico Analista" con Órdenes y Captura, lo asigna y propaga Catálogo al editar', async () => {
    // Precondición: no existe un rol llamado "Químico Analista".
    const listadoInicial = await request(app.getHttpServer())
      .get('/api/roles')
      .set(HEADERS_ADMIN)
      .expect(200);
    expect(
      listadoInicial.body.some(
        (rol: { name: string }) => normalizarNombre(rol.name) === 'quimico analista',
      ),
    ).toBe(false);

    // Paso 1 y 2: crear el rol con únicamente "Órdenes" y "Captura de Resultados".
    const creado = await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS_ADMIN)
      .send({ name: 'Químico Analista', permissions: [ORDENES, CAPTURA] })
      .expect(201);
    expect(creado.body).toMatchObject({
      name: 'Químico Analista',
      userCount: 0,
      permissions: [ORDENES, CAPTURA],
    });

    // El rol queda disponible para asignarse al personal.
    const listadoTrasCrear = await request(app.getHttpServer())
      .get('/api/roles')
      .set(HEADERS_ADMIN)
      .expect(200);
    expect(listadoTrasCrear.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: creado.body.id, name: 'Químico Analista', userCount: 0 }),
      ]),
    );

    // Paso 3: asignarlo a un usuario de prueba.
    const usuarioDePrueba = 901;
    repositorio.asignarUsuario(usuarioDePrueba, creado.body.id);

    const permisosAntes = await request(app.getHttpServer())
      .get('/api/roles/effective')
      .set(sesionDeUsuario(usuarioDePrueba))
      .expect(200);
    expect(permisosAntes.body).toEqual({
      role: { id: creado.body.id, name: 'Químico Analista' },
      permissions: [ORDENES, CAPTURA],
    });

    // Paso 4: editar agregando "Catálogo de Estudios".
    const editado = await request(app.getHttpServer())
      .put(`/api/roles/${creado.body.id}`)
      .set(HEADERS_ADMIN)
      .send({ name: 'Químico Analista', permissions: [ORDENES, CAPTURA, CATALOGO] })
      .expect(200);
    expect(editado.body).toMatchObject({
      id: creado.body.id,
      affectedUsers: 1,
      permissions: [CATALOGO, ORDENES, CAPTURA],
    });
    expect(editado.body.message).toContain('1 usuario(s)');

    // El usuario asignado recibe el nuevo permiso automáticamente.
    const permisosDespues = await request(app.getHttpServer())
      .get('/api/roles/effective')
      .set(sesionDeUsuario(usuarioDePrueba))
      .expect(200);
    expect(permisosDespues.body.role).toEqual({ id: creado.body.id, name: 'Químico Analista' });
    expect(permisosDespues.body.permissions).toEqual([CATALOGO, ORDENES, CAPTURA]);

    // El rol sigue siendo el mismo, ahora con 1 usuario, y quedó auditado.
    const listadoFinal = await request(app.getHttpServer())
      .get('/api/roles')
      .set(HEADERS_ADMIN)
      .expect(200);
    expect(
      listadoFinal.body.filter(
        (rol: { name: string }) => normalizarNombre(rol.name) === 'quimico analista',
      ),
    ).toEqual([
      expect.objectContaining({ id: creado.body.id, userCount: 1, permissions: [CATALOGO, ORDENES, CAPTURA] }),
    ]);

    const auditoria = await request(app.getHttpServer())
      .get('/api/roles/audit')
      .set(HEADERS_ADMIN)
      .expect(200);
    expect(auditoria.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ roleId: creado.body.id, action: 'create' }),
        expect.objectContaining({
          roleId: creado.body.id,
          action: 'update',
          before: { name: 'Químico Analista', permissions: [ORDENES, CAPTURA] },
          after: { name: 'Químico Analista', permissions: [CATALOGO, ORDENES, CAPTURA] },
        }),
      ]),
    );
  });

  it('CP-7.1-N · rechaza nombre vacío, nombre duplicado y falta de permisos sin crear el rol', async () => {
    // Precondición: existe el rol "Químico Analista".
    repositorio.agregar('Químico Analista', [ORDENES, CAPTURA]);
    const cantidadInicial = repositorio.roles.length;

    // Paso 2a: nombre vacío sin permisos. El sistema rechaza la captura; al validar
    // primero el arreglo de permisos, el mensaje que se muestra es el de permisos.
    const vacioSinPermisos = await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS_ADMIN)
      .send({ name: '', permissions: [] })
      .expect(400);
    expect(JSON.stringify(vacioSinPermisos.body)).toContain('Selecciona al menos un permiso');

    // La regla del nombre también se valida: solo espacios con permisos válidos.
    const soloEspacios = await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS_ADMIN)
      .send({ name: '   ', permissions: [CAPTURA] })
      .expect(400);
    expect(JSON.stringify(soloEspacios.body)).toContain('El nombre del rol es obligatorio');

    // Paso 2b: nombre duplicado sin permisos: se exige seleccionar al menos uno.
    const duplicadoSinPermisos = await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS_ADMIN)
      .send({ name: 'Químico Analista', permissions: [] })
      .expect(400);
    expect(JSON.stringify(duplicadoSinPermisos.body)).toContain('Selecciona al menos un permiso');

    // Paso 2c: nombre duplicado con permisos: se rechaza por unicidad normalizada.
    const duplicado = await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS_ADMIN)
      .send({ name: ' químico   analista ', permissions: [CAPTURA] })
      .expect(409);
    expect(JSON.stringify(duplicado.body)).toContain('Ya existe un rol con ese nombre');

    // No se crea ningún rol nuevo.
    expect(repositorio.roles).toHaveLength(cantidadInicial);
    const listado = await request(app.getHttpServer())
      .get('/api/roles')
      .set(HEADERS_ADMIN)
      .expect(200);
    expect(
      listado.body.filter(
        (rol: { name: string }) => normalizarNombre(rol.name) === 'quimico analista',
      ),
    ).toHaveLength(1);
    expect(listado.body).toHaveLength(cantidadInicial);
  });
});
