import type { INestApplication } from '@nestjs/common';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '../../__tests__/sesion-de-prueba';
import { PrismaService } from '../../prisma/prisma.service';
import { CLAVES_PERMISO, PERMISO_ADMINISTRACION } from './dominio/roles.catalogo';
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
 * Pruebas de aceptación de la HU 7.1.
 * Cada bloque describe un criterio de aceptación de docs/HU-7.1.md.
 */

const PERMISOS_QUIMICO = ['recepcion.pacientes_ordenes', 'resultados.captura'];

const HEADERS_ADMIN = {
  'x-tenant-id': '1',
  'x-user-name': 'Admin QA',
  'x-user-role': 'admin',
};

function headersDeUsuario(userId: number, role = 'chemist') {
  return {
    'x-tenant-id': '1',
    'x-user-name': 'Usuario QA',
    'x-user-role': role,
    'x-user-id': String(userId),
  };
}

class RepositorioEnMemoria implements RolesRepository {
  roles: RolRegistro[] = [];
  auditoria: AuditoriaRol[] = [];
  asignaciones = new Map<number, number>();
  private siguienteId = 1;

  constructor() {
    this.agregar(1, 'Administradora', [PERMISO_ADMINISTRACION], 1);
  }

  agregar(tenantId: number, name: string, permissions: string[], users = 0): RolRegistro {
    const rol: RolRegistro = {
      id: this.siguienteId++,
      tenantId,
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

  asignarUsuario(userId: number, roleId: number): void {
    this.asignaciones.set(userId, roleId);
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

    const rol = this.agregar(datos.tenantId, datos.name, datos.permissions);
    rol.normalizedName = datos.normalizedName;
    this.auditoria.push({
      id: this.auditoria.length + 1,
      tenantId: datos.tenantId,
      roleId: rol.id,
      userName: datos.userName,
      action: 'create',
      before: null,
      after: { name: rol.name, permissions: datos.permissions.slice().sort() },
      createdAt: new Date('2026-12-01T10:05:00Z'),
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
      const otrosAdministradores = this.roles.some(
        item =>
          item.tenantId === datos.tenantId &&
          item.id !== datos.id &&
          item.permissions.some(permiso => permiso.permissionKey === PERMISO_ADMINISTRACION),
      );
      if (!otrosAdministradores) {
        throw new ConflictException(
          'El laboratorio debe conservar al menos un rol con permiso de administración de usuarios y roles',
        );
      }
    }

    const antes = { name: rol.name, permissions: anteriores.slice().sort() };
    rol.name = datos.name;
    rol.normalizedName = datos.normalizedName;
    rol.permissions = datos.permissions.map(permissionKey => ({ permissionKey }));
    rol.updatedAt = new Date('2026-12-01T10:10:00Z');
    this.auditoria.push({
      id: this.auditoria.length + 1,
      tenantId: datos.tenantId,
      roleId: rol.id,
      userName: datos.userName,
      action: 'update',
      before: antes,
      after: { name: rol.name, permissions: datos.permissions.slice().sort() },
      createdAt: new Date('2026-12-01T10:10:00Z'),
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

describe('HU 7.1 · criterios de aceptación de roles personalizados', () => {
  let app: INestApplication;
  let repositorio: RepositorioEnMemoria;

  beforeEach(async () => {
    repositorio = new RepositorioEnMemoria();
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

  describe('CA 1 · crear un rol personalizado', () => {
    it('persiste el rol, lo lista con 0 usuarios, lo deja disponible y audita la creación', async () => {
      const creado = await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: 'Químico Analista', permissions: PERMISOS_QUIMICO })
        .expect(201);

      expect(creado.body).toMatchObject({
        name: 'Químico Analista',
        userCount: 0,
        affectedUsers: 0,
        permissions: [...PERMISOS_QUIMICO].sort(),
      });
      expect(creado.body.message).toContain('Rol creado');

      const detalle = await request(app.getHttpServer())
        .get(`/api/roles/${creado.body.id}`)
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(detalle.body).toMatchObject({ id: creado.body.id, userCount: 0 });

      const listado = await request(app.getHttpServer())
        .get('/api/roles')
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(listado.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: creado.body.id, name: 'Químico Analista', userCount: 0 }),
        ]),
      );

      const auditoria = await request(app.getHttpServer())
        .get('/api/roles/audit')
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(auditoria.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            roleId: creado.body.id,
            action: 'create',
            userName: 'Admin QA',
            before: null,
            after: {
              name: 'Químico Analista',
              permissions: [...PERMISOS_QUIMICO].sort(),
            },
          }),
        ]),
      );
    });

    it('deja el rol creado disponible para asignarse y resolver permisos efectivos', async () => {
      const creado = await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: 'Químico Analista', permissions: PERMISOS_QUIMICO })
        .expect(201);

      repositorio.asignarUsuario(55, creado.body.id);

      const efectivo = await request(app.getHttpServer())
        .get('/api/roles/effective')
        .set(headersDeUsuario(55))
        .expect(200);

      expect(efectivo.body).toEqual({
        role: { id: creado.body.id, name: 'Químico Analista' },
        permissions: [...PERMISOS_QUIMICO].sort(),
      });
    });
  });

  describe('CA 2 · editar permisos y propagar el cambio', () => {
    it('actualiza el mismo rol y propaga los permisos a sus usuarios sin reasignarlos', async () => {
      const rol = repositorio.agregar(1, 'Químico Analista', ['resultados.captura'], 3);
      const usuarios = [101, 102, 103];
      usuarios.forEach(userId => repositorio.asignarUsuario(userId, rol.id));

      const editado = await request(app.getHttpServer())
        .put(`/api/roles/${rol.id}`)
        .set(HEADERS_ADMIN)
        .send({
          name: 'Químico Analista',
          permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
        })
        .expect(200);

      expect(editado.body).toMatchObject({ id: rol.id, affectedUsers: 3 });
      expect(editado.body.message).toContain('3 usuario(s)');

      const listado = await request(app.getHttpServer())
        .get('/api/roles')
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(
        listado.body.filter(
          (item: { name: string }) => normalizarNombre(item.name) === 'quimico analista',
        ),
      ).toHaveLength(1);

      for (const userId of usuarios) {
        const efectivo = await request(app.getHttpServer())
          .get('/api/roles/effective')
          .set(headersDeUsuario(userId))
          .expect(200);
        expect(efectivo.body.role).toEqual({ id: rol.id, name: 'Químico Analista' });
        expect(efectivo.body.permissions).toEqual([
          'catalogo.estudios_rangos',
          'resultados.captura',
        ]);
      }

      const auditoria = await request(app.getHttpServer())
        .get('/api/roles/audit')
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(auditoria.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            roleId: rol.id,
            action: 'update',
            userName: 'Admin QA',
            before: { name: 'Químico Analista', permissions: ['resultados.captura'] },
            after: {
              name: 'Químico Analista',
              permissions: ['catalogo.estudios_rangos', 'resultados.captura'],
            },
          }),
        ]),
      );
    });
  });

  describe('CA 3 · validaciones de datos (caso negativo)', () => {
    it('rechaza el nombre vacío o compuesto solo por espacios sin crear el rol', async () => {
      const cantidadInicial = repositorio.roles.length;

      await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: '', permissions: PERMISOS_QUIMICO })
        .expect(400);

      const soloEspacios = await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: '   ', permissions: PERMISOS_QUIMICO })
        .expect(400);
      expect(JSON.stringify(soloEspacios.body)).toContain('El nombre del rol es obligatorio');

      expect(repositorio.roles).toHaveLength(cantidadInicial);
    });

    it('rechaza nombres fuera del rango de 2 a 60 caracteres', async () => {
      for (const name of ['A', 'x'.repeat(61)]) {
        const respuesta = await request(app.getHttpServer())
          .post('/api/roles')
          .set(HEADERS_ADMIN)
          .send({ name, permissions: PERMISOS_QUIMICO })
          .expect(400);
        expect(JSON.stringify(respuesta.body)).toContain('entre 2 y 60 caracteres');
      }
    });

    it('rechaza un nombre duplicado ignorando mayúsculas, acentos y espacios extremos', async () => {
      repositorio.agregar(1, 'Químico Analista', ['resultados.captura']);

      const respuesta = await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: ' químico   analista ', permissions: PERMISOS_QUIMICO })
        .expect(409);

      expect(JSON.stringify(respuesta.body)).toContain('Ya existe un rol con ese nombre');
    });

    it('rechaza un rol sin permisos o con permisos desconocidos', async () => {
      await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: 'Sin permisos', permissions: [] })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: 'Sin permisos', permissions: undefined })
        .expect(400);

      const invalido = await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: 'Permiso inventado', permissions: ['permiso.inventado'] })
        .expect(400);
      expect(JSON.stringify(invalido.body)).toContain('permisos no son válidos');
    });

    it('no modifica un rol existente cuando una edición es inválida', async () => {
      const rol = repositorio.agregar(1, 'Químico Analista', ['resultados.captura']);

      await request(app.getHttpServer())
        .put(`/api/roles/${rol.id}`)
        .set(HEADERS_ADMIN)
        .send({ name: 'Químico Analista', permissions: [] })
        .expect(400);

      await request(app.getHttpServer())
        .put(`/api/roles/${rol.id}`)
        .set(HEADERS_ADMIN)
        .send({ name: '   ', permissions: PERMISOS_QUIMICO })
        .expect(400);

      const detalle = await request(app.getHttpServer())
        .get(`/api/roles/${rol.id}`)
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(detalle.body.name).toBe('Químico Analista');
      expect(detalle.body.permissions).toEqual(['resultados.captura']);
    });
  });

  describe('reglas de negocio transversales', () => {
    it('aísla los roles por laboratorio (tenant)', async () => {
      await request(app.getHttpServer())
        .post('/api/roles')
        .set(HEADERS_ADMIN)
        .send({ name: 'Auditor de calidad', permissions: ['resultados.captura'] })
        .expect(201);

      const tenant2 = { ...HEADERS_ADMIN, 'x-tenant-id': '2' };

      const listadoTenant2 = await request(app.getHttpServer())
        .get('/api/roles')
        .set(tenant2)
        .expect(200);
      expect(listadoTenant2.body).toEqual([]);

      const mismoNombreOtroTenant = await request(app.getHttpServer())
        .post('/api/roles')
        .set(tenant2)
        .send({ name: 'Auditor de calidad', permissions: ['resultados.captura'] })
        .expect(201);
      expect(mismoNombreOtroTenant.body.name).toBe('Auditor de calidad');

      const auditoriaTenant2 = await request(app.getHttpServer())
        .get('/api/roles/audit')
        .set(tenant2)
        .expect(200);
      expect(auditoriaTenant2.body).toHaveLength(1);
      expect(auditoriaTenant2.body[0]).toMatchObject({ tenantId: 2 });
    });

    it('rechaza con 403 a usuarios sin permiso de administración', async () => {
      const rol = repositorio.roles[0];
      const sinPermiso = { ...HEADERS_ADMIN, 'x-user-role': 'receptionist' };

      await request(app.getHttpServer()).get('/api/roles').set(sinPermiso).expect(403);
      await request(app.getHttpServer()).get('/api/roles/audit').set(sinPermiso).expect(403);
      await request(app.getHttpServer())
        .get(`/api/roles/${rol.id}`)
        .set(sinPermiso)
        .expect(403);
      await request(app.getHttpServer())
        .post('/api/roles')
        .set(sinPermiso)
        .send({ name: 'No autorizado', permissions: ['resultados.captura'] })
        .expect(403);
      await request(app.getHttpServer())
        .put(`/api/roles/${rol.id}`)
        .set(sinPermiso)
        .send({ name: 'Administradora', permissions: [PERMISO_ADMINISTRACION] })
        .expect(403);
    });

    it('acepta los alias de administrador existentes en la sesión', async () => {
      for (const rol of ['Administradora', 'Administrador']) {
        await request(app.getHttpServer())
          .get('/api/roles')
          .set({ ...HEADERS_ADMIN, 'x-user-role': rol })
          .expect(200);
      }

      const efectivo = await request(app.getHttpServer())
        .get('/api/roles/effective')
        .set(headersDeUsuario(101, 'receptionist'))
        .expect(200);
      expect(efectivo.body).toEqual({ role: null, permissions: [] });
    });

    it('impide dejar el laboratorio sin ningún rol administrador', async () => {
      const administradora = repositorio.roles[0];

      await request(app.getHttpServer())
        .put(`/api/roles/${administradora.id}`)
        .set(HEADERS_ADMIN)
        .send({ name: administradora.name, permissions: ['resultados.captura'] })
        .expect(409);

      repositorio.agregar(1, 'Administradora suplente', [PERMISO_ADMINISTRACION]);

      await request(app.getHttpServer())
        .put(`/api/roles/${administradora.id}`)
        .set(HEADERS_ADMIN)
        .send({ name: administradora.name, permissions: ['resultados.captura'] })
        .expect(200);
    });

    it('mantiene la auditoría como bitácora de solo lectura', async () => {
      const antes = await request(app.getHttpServer())
        .get('/api/roles/audit')
        .set(HEADERS_ADMIN)
        .expect(200);

      await request(app.getHttpServer())
        .put('/api/roles/audit')
        .set(HEADERS_ADMIN)
        .send({ action: 'update' })
        .expect(400);
      await request(app.getHttpServer())
        .delete('/api/roles/audit')
        .set(HEADERS_ADMIN)
        .expect(404);

      const despues = await request(app.getHttpServer())
        .get('/api/roles/audit')
        .set(HEADERS_ADMIN)
        .expect(200);
      expect(despues.body).toEqual(antes.body);
    });

    it('expone el catálogo completo de permisos y rechaza IDs inválidos', async () => {
      const catalogo = await request(app.getHttpServer())
        .get('/api/roles/permissions')
        .set(HEADERS_ADMIN)
        .expect(200);

      const claves = catalogo.body.flatMap(
        (modulo: { submodules: Array<{ key: string }> }) =>
          modulo.submodules.map(submodulo => submodulo.key),
      );
      expect(claves.slice().sort()).toEqual([...CLAVES_PERMISO].sort());

      await request(app.getHttpServer()).get('/api/roles/abc').set(HEADERS_ADMIN).expect(400);
      await request(app.getHttpServer()).get('/api/roles/9999').set(HEADERS_ADMIN).expect(404);
      await request(app.getHttpServer())
        .put('/api/roles/9999')
        .set(HEADERS_ADMIN)
        .send({ name: 'Inexistente', permissions: ['resultados.captura'] })
        .expect(404);
    });
  });
});
