import 'reflect-metadata';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AuthController } from '../../auth/auth.controller';
import { AuthService } from '../../auth/auth.service';
import { hashClave } from '../../auth/claves';
import { PERMISO } from '../../auth/decoradores/permiso.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { SesionGuard } from '../../auth/guards/sesion.guard';
import { IntentosService } from '../../auth/intentos.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AccesosController } from './accesos.controller';
import {
  AsignacionInvalidaError,
  EmpleadoNoEncontradoError,
  SucursalAjenaError,
  SucursalDeSesionRequeridaError,
} from './dominio/accesos.errors';

const clave = 'Clave de pruebas 123';
const ip = '127.0.0.1';
const CENTRAL = 4;
const NORTE = 8;
const SUR = 9;
const AJENA = 50;

type Usuario = { id: number; tenantId: number; fullName: string; email: string; isActive: boolean;
  branchId: number | null; roleId: number; passwordHash: string };

// Base en memoria compartida por el módulo de accesos y por el inicio de sesión de la HU 7.5.
function escenario(passwordHash: string) {
  const sucursales = [
    { id: CENTRAL, tenantId: 1, name: 'Clínica Central' },
    { id: NORTE, tenantId: 1, name: 'Clínica Norte' },
    { id: SUR, tenantId: 1, name: 'Clínica Sur' },
    { id: AJENA, tenantId: 2, name: 'Sucursal de otro laboratorio' },
  ];
  const roles = [
    { id: 1, tenantId: 1, name: 'Administración', permissions: [{ permissionKey: 'administracion.usuarios_roles' }] },
    { id: 2, tenantId: 1, name: 'Recepción', permissions: [{ permissionKey: 'recepcion.pacientes_ordenes' }] },
    { id: 3, tenantId: 2, name: 'Administración', permissions: [{ permissionKey: 'administracion.usuarios_roles' }] },
  ];
  const usuarios: Usuario[] = [
    { id: 2, tenantId: 1, fullName: 'Laura Méndez', email: 'laura@example.com', isActive: true, branchId: CENTRAL, roleId: 1, passwordHash },
    { id: 3, tenantId: 1, fullName: 'Carlos Ibarra', email: 'carlos@example.com', isActive: true, branchId: CENTRAL, roleId: 2, passwordHash },
    { id: 7, tenantId: 2, fullName: 'Persona ajena', email: 'ajena@example.com', isActive: true, branchId: AJENA, roleId: 3, passwordHash },
  ];
  let adicionales: { userId: number; branchId: number }[] = [];
  type Fila = { digest: string; userId: number; branchId: number | null; expiresAt: Date };
  const sesiones = new Map<string, Fila>();
  const intentos = new Map<string, number>();

  const sucursal = (id: number | null) => sucursales.find(s => s.id === id) ?? null;
  const rol = (u: Usuario) => roles.find(r => r.id === u.roleId)!;
  const extrasDe = (u: Usuario) => adicionales.filter(a => a.userId === u.id);
  const empleado = (u: Usuario) => ({ id: u.id, fullName: u.fullName, email: u.email, isActive: u.isActive, branchId: u.branchId,
    assignedRole: { name: rol(u).name }, extraBranches: extrasDe(u).map(a => ({ branchId: a.branchId })) });
  const cuenta = (u: Usuario) => ({ ...u, tenant: { name: 'Lab QA', status: 'active', branches: sucursales.filter(s => s.tenantId === u.tenantId) },
    branch: sucursal(u.branchId), extraBranches: extrasDe(u).map(a => ({ branch: sucursal(a.branchId)! })), assignedRole: rol(u) });
  const porId = (id: number) => usuarios.find(u => u.id === id);

  const db = {
    branch: {
      findMany: async ({ where }) => sucursales.filter(s => s.tenantId === where.tenantId)
        .sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ id: s.id, name: s.name })),
    },
    user: {
      findMany: async ({ where }) => usuarios.filter(u => u.tenantId === where.tenantId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)).map(empleado),
      findFirst: async ({ where }) => {
        const u = porId(where.id);
        return u && u.tenantId === where.tenantId ? empleado(u) : null;
      },
      findUniqueOrThrow: async ({ where }) => empleado(porId(where.id)!),
      findUnique: async ({ where }) => {
        const u = usuarios.find(x => x.email === where.email);
        return u ? cuenta(u) : null;
      },
      update: async ({ where, data }) => Object.assign(porId(where.id)!, data),
      updateMany: async () => ({ count: 0 }),
    },
    userBranch: {
      deleteMany: async ({ where }) => { adicionales = adicionales.filter(a => a.userId !== where.userId); },
      createMany: async ({ data }) => { adicionales.push(...data); },
    },
    authEvent: { create: async () => {} },
    authSession: {
      create: async ({ data }: { data: Fila }) => sesiones.set(data.digest, data),
      findUnique: async ({ where }) => {
        const fila = sesiones.get(where.digest);
        return fila ? { ...fila, user: cuenta(porId(fila.userId)!) } : null;
      },
      deleteMany: async ({ where }) => ({ count: Number(sesiones.delete(where.digest)) }),
    },
    $executeRaw: async (_sql: unknown, key: string) => { if (!intentos.has(key)) intentos.set(key, 0); },
    loginAttempt: {
      deleteMany: async () => ({ count: 0 }),
      findMany: async ({ where }) => where.key.in.map((key: string) => ({ count: intentos.get(key) })),
      updateMany: async ({ where, data }) => {
        for (const key of where.key.in) intentos.set(key, intentos.get(key)! + (data.count.increment ?? -data.count.decrement));
      },
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };

  const prisma = db as unknown as PrismaService;
  const accesos = new AccesosController(prisma);
  const auth = new AuthService(prisma, new IntentosService(prisma));
  const authController = new AuthController(auth);
  const guard = new SesionGuard(new Reflector(), auth, prisma);
  const cookie = jest.fn();
  const res = { cookie, clearCookie: jest.fn() } as unknown as Response;
  const req = (token?: string) => ({ headers: { cookie: token ? 'softlab_sesion=' + token : '' }, ip, params: {} }) as unknown as Request;
  const token = () => cookie.mock.lastCall![1] as string;

  const admin: Sesion = { tenantId: 1, nombre: 'Laura Méndez', usuarioId: 2, sucursalId: CENTRAL };
  const login = (correo: string) => authController.login({ usuario: correo, clave }, req(), res);
  const elegir = (sucursalId: number, pendiente: string) => authController.seleccionar({ sucursalId }, req(pendiente), res);
  const listarComo = (sesionToken: string) => guard.canActivate({
    getHandler: () => AccesosController.prototype.listar, getClass: () => AccesosController,
    switchToHttp: () => ({ getRequest: () => req(sesionToken) }),
  } as unknown as ExecutionContext);

  return { accesos, auth, admin, login, elegir, listarComo, token, adicionales: () => adicionales, porId };
}

describe('HU 7.3 – Control de acceso multisucursal', () => {
  let hash: string;
  let e: ReturnType<typeof escenario>;
  beforeAll(async () => { hash = await hashClave(clave); });
  beforeEach(() => { e = escenario(hash); });

  it('solo el permiso de administración de usuarios entra al módulo', async () => {
    expect(Reflect.getMetadata(PERMISO, AccesosController)).toEqual(['administracion.usuarios_roles']);
    await e.login('carlos@example.com');
    await expect(e.listarComo(e.token())).rejects.toMatchObject({ status: 403 });
    await e.login('laura@example.com');
    await expect(e.listarComo(e.token())).resolves.toBe(true);
  });

  it('lista las sucursales y empleados del laboratorio sin mezclar otros laboratorios', async () => {
    const { sucursales, empleados } = await e.accesos.listar(e.admin);
    expect(sucursales.map(s => s.id)).toEqual([CENTRAL, NORTE, SUR]);
    expect(empleados).toEqual([
      { id: 3, nombre: 'Carlos Ibarra', correo: 'carlos@example.com', rol: 'Recepción', activo: true, principalId: CENTRAL, sucursalIds: [CENTRAL] },
      { id: 2, nombre: 'Laura Méndez', correo: 'laura@example.com', rol: 'Administración', activo: true, principalId: CENTRAL, sucursalIds: [CENTRAL] },
    ]);
  });

  it('asigna varias sucursales y el empleado solo puede iniciar sesión en ellas', async () => {
    const actualizado = await e.accesos.asignar(e.admin, 3, { sucursalIds: [NORTE, CENTRAL], principalId: NORTE });
    expect(actualizado).toMatchObject({ principalId: NORTE, sucursalIds: [NORTE, CENTRAL] });
    expect(e.porId(3)!.branchId).toBe(NORTE);
    expect(e.adicionales()).toEqual([{ userId: 3, branchId: CENTRAL }]);

    expect(await e.login('carlos@example.com')).toEqual({ sucursales: [{ id: NORTE, name: 'Clínica Norte' }, { id: CENTRAL, name: 'Clínica Central' }] });
    const pendiente = e.token();
    await expect(e.elegir(SUR, pendiente)).rejects.toMatchObject({ status: 403 });
    expect(await e.elegir(NORTE, pendiente)).toMatchObject({ sesion: { usuarioId: 3, sucursalId: NORTE } });
  });

  it('con una sola sucursal el empleado entra directo a ella', async () => {
    await e.accesos.asignar(e.admin, 3, { sucursalIds: [SUR] });
    expect(await e.login('carlos@example.com')).toMatchObject({ sesion: { sucursalId: SUR, sucursal: 'Clínica Sur' } });
  });

  it('al retirar una sucursal, la sesión abierta en ella deja de valer para registrar datos', async () => {
    await e.accesos.asignar(e.admin, 3, { sucursalIds: [CENTRAL, NORTE] });
    await e.login('carlos@example.com');
    const enNorte = e.token();
    await e.elegir(NORTE, enNorte);
    const sesionNorte = e.token();
    await expect(e.auth.autenticar(sesionNorte)).resolves.toMatchObject({ sucursalId: NORTE });

    await e.accesos.asignar(e.admin, 3, { sucursalIds: [CENTRAL] });
    await expect(e.auth.autenticar(sesionNorte)).rejects.toMatchObject({ status: 401 });
  });

  it('sin sucursales asignadas el empleado no puede iniciar sesión', async () => {
    const actualizado = await e.accesos.asignar(e.admin, 3, { sucursalIds: [] });
    expect(actualizado).toMatchObject({ principalId: null, sucursalIds: [] });
    await expect(e.login('carlos@example.com')).rejects.toMatchObject({ status: 403, message: expect.stringContaining('no tiene sucursales') });
  });

  it('rechaza sucursales y empleados de otro laboratorio', async () => {
    await expect(e.accesos.asignar(e.admin, 3, { sucursalIds: [CENTRAL, AJENA] })).rejects.toBeInstanceOf(SucursalAjenaError);
    await expect(e.accesos.asignar(e.admin, 7, { sucursalIds: [CENTRAL] })).rejects.toBeInstanceOf(EmpleadoNoEncontradoError);
    await expect(e.accesos.asignar(e.admin, 3, { sucursalIds: [CENTRAL], extra: true })).rejects.toBeInstanceOf(AsignacionInvalidaError);
    expect(e.porId(3)!.branchId).toBe(CENTRAL);
  });

  it('el administrador no puede quitarse la sucursal donde tiene la sesión abierta', async () => {
    await expect(e.accesos.asignar(e.admin, 2, { sucursalIds: [NORTE] })).rejects.toBeInstanceOf(SucursalDeSesionRequeridaError);
    await expect(e.accesos.asignar(e.admin, 2, { sucursalIds: [NORTE, CENTRAL] })).resolves.toMatchObject({ sucursalIds: [CENTRAL, NORTE] });
  });
});
