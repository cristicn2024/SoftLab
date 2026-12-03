import type { INestApplication } from '@nestjs/common';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../__tests__/sesion-de-prueba';
import { PrismaService } from '../../prisma/prisma.service';
import { PERMISO_ADMINISTRACION } from './dominio/roles.catalogo';
import type { RolesRepository } from './dominio/roles.repository';
import { quitaPermisoAdministracion, normalizarNombre } from './dominio/roles.rules';
import type {
  ActualizarRolDatos,
  AuditoriaRol,
  CrearRolDatos,
  RolRegistro,
} from './dominio/roles.types';
import { RolesModule } from './roles.module';
import { ROLES_REPOSITORY } from './roles.tokens';

const HEADERS = {
  'x-tenant-id': '1',
  'x-user-name': 'Admin QA',
  'x-user-role': 'admin',
};

class RepositorioFalso implements RolesRepository {
  roles: RolRegistro[] = [];
  auditoria: AuditoriaRol[] = [];
  usuarios: Map<number, number> = new Map();
  private siguienteId = 1;

  constructor() {
    this.agregar('Administradora', [PERMISO_ADMINISTRACION], 1);
  }

  asignar(userId: number, roleId: number): void {
    this.usuarios.set(userId, roleId);
  }

  agregar(name: string, permissions: string[], users = 0): RolRegistro {
    const rol: RolRegistro = {
      id: this.siguienteId++,
      tenantId: 1,
      name,
      normalizedName: normalizarNombre(name),
      isSystem: false,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      updatedAt: new Date('2026-12-01T10:00:00Z'),
      permissions: permissions.map(permissionKey => ({ permissionKey })),
      _count: { users },
    };
    this.roles.push(rol);
    return rol;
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
      after: { name: rol.name, permissions: datos.permissions },
      createdAt: new Date(),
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
      const otros = this.roles.filter(
        item =>
          item.tenantId === datos.tenantId &&
          item.id !== datos.id &&
          item.permissions.some(permiso => permiso.permissionKey === PERMISO_ADMINISTRACION),
      );
      if (otros.length === 0) {
        throw new ConflictException(
          'El laboratorio debe conservar al menos un rol con permiso de administración de usuarios y roles',
        );
      }
    }

    const antes = { name: rol.name, permissions: anteriores.slice().sort() };
    rol.name = datos.name;
    rol.normalizedName = datos.normalizedName;
    rol.permissions = datos.permissions.map(permissionKey => ({ permissionKey }));
    rol.updatedAt = new Date();
    this.auditoria.push({
      id: this.auditoria.length + 1,
      tenantId: datos.tenantId,
      roleId: rol.id,
      userName: datos.userName,
      action: 'update',
      before: antes,
      after: { name: rol.name, permissions: datos.permissions },
      createdAt: new Date(),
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
    const roleId = this.usuarios.get(userId);
    const rol = this.roles.find(
      item => item.tenantId === tenantId && item.id === roleId,
    );
    if (rol === undefined) return { role: null, permissions: [] };
    return {
      role: { id: rol.id, name: rol.name },
      permissions: rol.permissions.map(permiso => permiso.permissionKey).sort(),
    };
  }
}

describe('API de roles y permisos (HU 7.1)', () => {
  let app: INestApplication;
  let repositorio: RepositorioFalso;

  beforeEach(async () => {
    repositorio = new RepositorioFalso();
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

  it('crea un rol, lo lista con cero usuarios y registra la auditoría', async () => {
    const creado = await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS)
      .send({
        name: 'Químico Analista',
        permissions: ['recepcion.pacientes_ordenes', 'resultados.captura'],
      })
      .expect(201);

    expect(creado.body).toMatchObject({
      name: 'Químico Analista',
      userCount: 0,
      permissions: ['recepcion.pacientes_ordenes', 'resultados.captura'],
      affectedUsers: 0,
    });
    expect(creado.body.message).toContain('Rol creado');

    const listado = await request(app.getHttpServer()).get('/api/roles').set(HEADERS).expect(200);
    expect(listado.body).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Químico Analista', userCount: 0 })]),
    );

    const auditoria = await request(app.getHttpServer())
      .get('/api/roles/audit')
      .set(HEADERS)
      .expect(200);
    expect(auditoria.body[0]).toMatchObject({ action: 'create', userName: 'Admin QA' });
  });

  it('edita permisos y reporta los usuarios afectados sin duplicar el rol', async () => {
    const rol = repositorio.agregar('Químico Analista', ['resultados.captura'], 3);

    const respuesta = await request(app.getHttpServer())
      .put(`/api/roles/${rol.id}`)
      .set(HEADERS)
      .send({
        name: 'Químico Analista',
        permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
      })
      .expect(200);

    expect(respuesta.body.affectedUsers).toBe(3);
    expect(respuesta.body.message).toContain('3 usuario(s)');
    expect(repositorio.roles).toHaveLength(2);

    const detalle = await request(app.getHttpServer())
      .get(`/api/roles/${rol.id}`)
      .set(HEADERS)
      .expect(200);
    expect(detalle.body.permissions).toEqual(['catalogo.estudios_rangos', 'resultados.captura']);
  });

  it('rechaza nombres vacíos, duplicados o sin permisos', async () => {
    await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS)
      .send({ name: '   ', permissions: ['resultados.captura'] })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS)
      .send({ name: 'Químico Analista', permissions: [] })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS)
      .send({ name: 'Químico Analista', permissions: ['permiso.inventado'] })
      .expect(400);

    repositorio.agregar('Químico Analista', ['resultados.captura']);
    await request(app.getHttpServer())
      .post('/api/roles')
      .set(HEADERS)
      .send({ name: ' químico   analista ', permissions: ['resultados.captura'] })
      .expect(409);
  });

  it('impide retirar el último permiso de administración del laboratorio', async () => {
    const administradora = repositorio.roles[0];
    await request(app.getHttpServer())
      .put(`/api/roles/${administradora.id}`)
      .set(HEADERS)
      .send({ name: administradora.name, permissions: ['resultados.captura'] })
      .expect(409);
    expect(administradora.permissions.map(permiso => permiso.permissionKey)).toEqual([
      PERMISO_ADMINISTRACION,
    ]);
  });

  it('refleja de inmediato los permisos vigentes del rol asignado', async () => {
    const rol = repositorio.agregar('Químico Analista', ['resultados.captura'], 1);
    repositorio.asignar(7, rol.id);
    const sesionUsuario = {
      ...HEADERS,
      'x-user-id': '7',
      'x-user-role': 'chemist',
    };

    const antes = await request(app.getHttpServer())
      .get('/api/roles/effective')
      .set(sesionUsuario)
      .expect(200);
    expect(antes.body).toEqual({
      role: { id: rol.id, name: 'Químico Analista' },
      permissions: ['resultados.captura'],
    });

    await request(app.getHttpServer())
      .put(`/api/roles/${rol.id}`)
      .set(HEADERS)
      .send({
        name: 'Químico Analista',
        permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
      })
      .expect(200);

    const despues = await request(app.getHttpServer())
      .get('/api/roles/effective')
      .set(sesionUsuario)
      .expect(200);
    expect(despues.body.permissions).toEqual([
      'catalogo.estudios_rangos',
      'resultados.captura',
    ]);
  });

  it('expone el catálogo de permisos y protege la gestión para administradores', async () => {
    const catalogo = await request(app.getHttpServer())
      .get('/api/roles/permissions')
      .set(HEADERS)
      .expect(200);
    const claves = catalogo.body.flatMap(
      (modulo: { submodules: Array<{ key: string }> }) =>
        modulo.submodules.map(submodulo => submodulo.key),
    );
    expect(claves).toHaveLength(7);

    await request(app.getHttpServer())
      .get('/api/roles')
      .set({ ...HEADERS, 'x-user-role': 'receptionist' })
      .expect(403);

    await request(app.getHttpServer()).get('/api/roles/999').set(HEADERS).expect(404);
    await request(app.getHttpServer()).get('/api/roles/abc').set(HEADERS).expect(400);
  });
});
