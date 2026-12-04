import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../../App';
import { api } from '../../../compartido/api';
import { SESION } from '../../../compartido/sesion';
import { listarRoles, type Rol } from '../../../services/roles';

vi.mock('../../../compartido/api', async (original) => {
  const real = await original<typeof import('../../../compartido/api')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn() } };
});
vi.mock('../../../services/roles', () => ({
  listarRoles: vi.fn(),
  listarPermisos: vi.fn(),
  listarAuditoria: vi.fn(),
  crearRol: vi.fn(),
  actualizarRol: vi.fn(),
}));
vi.mock('../../../pages/OrderCapturePage', () => ({ OrderCapturePage: () => <h1>Nueva orden</h1> }));
vi.mock('../../cobro/PaginaCobro', () => ({ default: () => <h1>Cobro de la orden</h1> }));
vi.mock('../../lista-de-trabajo/PaginaListaDeTrabajo', () => ({ default: () => <h1>Lista de trabajo</h1> }));

/**
 * Casos del plan de pruebas del Sprint 4 para la HU 7.2 en interfaz:
 * - CP-7.2-H (camino feliz)
 * - CP-7.2-N (caso negativo)
 *
 * Fuente: Plan de pruebas - Sprint 4 (SoftLab), sección 6.
 */

const ROL_ADMIN: Rol = {
  id: 1,
  name: 'Administradora',
  isSystem: true,
  userCount: 1,
  permissions: ['administracion.usuarios_roles', 'recepcion.pacientes_ordenes'],
  createdAt: '2026-12-03T10:00:00.000Z',
  updatedAt: '2026-12-03T10:00:00.000Z',
};

const ROL_RECEPCIONISTA: Rol = {
  id: 2,
  name: 'Recepcionista',
  isSystem: false,
  userCount: 0,
  permissions: ['recepcion.pacientes_ordenes'],
  createdAt: '2026-12-03T10:05:00.000Z',
  updatedAt: '2026-12-03T10:05:00.000Z',
};

const SESION_ADMIN = {
  tenantId: 1,
  usuarioId: 1,
  correo: 'laura.mendez@santalucia.demo',
  nombre: 'Laura Méndez',
  laboratorio: 'Laboratorio Santa Lucía',
  sucursalId: 10,
  sucursal: 'Matriz Centro',
  rol: 'admin',
  nombreRol: 'Administradora',
  permisos: [
    'recepcion.pacientes_ordenes',
    'catalogo.estudios_rangos',
    'resultados.captura',
    'resultados.validacion_firma',
    'administracion.usuarios_roles',
    'reportes.ventas_estadisticas',
  ],
};

const USUARIO_RECEPCION_1 = {
  id: 25,
  fullName: 'Ana Recepción',
  username: 'recepcion1',
  email: 'recepcion1@santalucia.demo',
  role: 'receptionist',
  roleName: 'Recepcionista',
  branchName: 'Matriz Centro',
  isActive: true,
  lastLoginAt: null,
  deactivatedAt: null,
};

function llenarCampo(etiqueta: RegExp | string, valor: string) {
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
}

describe('Plan de pruebas Sprint 4 · HU 7.2 (interfaz)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    SESION.laboratorio = '';
    SESION.sucursal = '';
    SESION.usuario = '';
    SESION.rol = '';
    SESION.usuarioId = 0;
    window.history.replaceState({}, '', '/administracion/usuarios');
    vi.mocked(listarRoles).mockResolvedValue([ROL_ADMIN, ROL_RECEPCIONISTA]);
  });

  it('CP-7.2-H · crea usuario "recepcion1" con rol "Recepcionista", cierra sesión y la interfaz restringe módulos', async () => {
    let sesionActual: typeof SESION_ADMIN | null = SESION_ADMIN;
    const usuarios = [
      {
        id: 1,
        fullName: 'Laura Méndez',
        username: 'laura.mendez',
        email: 'laura.mendez@santalucia.demo',
        role: 'admin',
        roleName: 'Administradora',
        branchName: 'Todas',
        isActive: true,
        lastLoginAt: null,
        deactivatedAt: null,
      },
    ];

    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === '/auth/sesion') {
        if (!sesionActual) throw { response: { status: 401 } };
        return { data: sesionActual };
      }
      if (url === '/users') return { data: { total: usuarios.length, activos: usuarios.length, usuarios } };
      if (url === '/accesos/sucursales') return { data: { sucursales: [{ id: 10, name: 'Matriz Centro' }], empleados: [] } };
      throw new Error(`GET inesperado: ${url}`);
    });

    vi.mocked(api.post).mockImplementation(async (url: string, body?: unknown) => {
      if (url === '/users') {
        usuarios.push(USUARIO_RECEPCION_1);
        return { data: USUARIO_RECEPCION_1 };
      }
      if (url === '/auth/logout') {
        sesionActual = null;
        return { data: null };
      }
      if (url === '/auth/login') {
        const payload = body as { usuario: string; clave: string };
        if (!payload.usuario.includes('@')) {
          throw {
            isAxiosError: true,
            response: { status: 400, data: { error: { mensaje: 'Ingresa un correo y una contraseña válidos.' } } },
          };
        }
        sesionActual = {
          ...SESION_ADMIN,
          usuarioId: 25,
          correo: 'recepcion1@santalucia.demo',
          nombre: 'Ana Recepción',
          rol: 'receptionist',
          nombreRol: 'Recepcionista',
          permisos: ['recepcion.pacientes_ordenes'],
        };
        return { data: { sesion: sesionActual } };
      }
      throw new Error(`POST inesperado: ${url}`);
    });

    render(<App />);

    // Paso 1: en gestión de usuarios, elegir crear nuevo usuario.
    await screen.findByRole('heading', { name: 'Usuarios' });
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    await screen.findByRole('heading', { name: 'Nuevo usuario' });

    // Paso 2 y 3: capturar datos, seleccionar rol personalizado "Recepcionista" y guardar.
    llenarCampo('Nombre completo', 'Ana Recepción');
    llenarCampo('Usuario', 'recepcion1');
    llenarCampo('Contraseña', 'Recep2026Segura!');
    llenarCampo('Confirmar contraseña', 'Recep2026Segura!');
    llenarCampo(/^Rol/, String(ROL_RECEPCIONISTA.id));
    llenarCampo('Sucursal', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/users',
        {
          nombre: 'Ana Recepción',
          usuario: 'recepcion1',
          clave: 'Recep2026Segura!',
          roleId: ROL_RECEPCIONISTA.id,
          branchId: 10,
        },
        expect.any(Object),
      ),
    );
    expect(await screen.findByText(/Usuario creado · recepcion1/)).toBeInTheDocument();

    // Paso 4: cerrar sesión e iniciar sesión con la cuenta creada.
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await screen.findByRole('heading', { name: 'Iniciar sesión' });

    llenarCampo(/Usuario o correo/, 'recepcion1@santalucia.demo');
    llenarCampo('Contraseña', 'Recep2026Segura!');
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    await screen.findByRole('heading', { name: 'Nueva orden' });
    expect(screen.queryByRole('button', { name: /Catálogo/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Administración/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reportes/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Captura de resultados' })).toBeNull();
  });

  it('CP-7.2-H (Paso 4 literal en interfaz) · LoginPage permite capturar e iniciar sesión con el usuario "recepcion1" sin "@"', async () => {
    vi.mocked(api.get).mockRejectedValue({ response: { status: 401 } });
    vi.mocked(api.post).mockResolvedValue({
      data: {
        sesion: {
          ...SESION_ADMIN,
          usuarioId: 25,
          correo: 'recepcion1@santalucia.demo',
          nombre: 'Ana Recepción',
          rol: 'receptionist',
          nombreRol: 'Recepcionista',
          permisos: ['recepcion.pacientes_ordenes'],
        },
      },
    });
    window.history.replaceState({}, '', '/login');

    render(<App />);
    const inputUsuario = (await screen.findByLabelText(/Usuario/)) as HTMLInputElement;

    // En un navegador real <input type="email"> invalida "recepcion1" por no tener "@".
    expect(inputUsuario.type).not.toBe('email');
    fireEvent.change(inputUsuario, { target: { value: 'recepcion1' } });
    expect(inputUsuario.checkValidity()).toBe(true);
  });

  it('CP-7.2-H (resultado esperado en menú) · la barra lateral limita la navegación exclusivamente a "Pacientes" y "Cobros"', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        ...SESION_ADMIN,
        usuarioId: 25,
        correo: 'recepcion1@santalucia.demo',
        nombre: 'Ana Recepción',
        rol: 'receptionist',
        nombreRol: 'Recepcionista',
        permisos: ['recepcion.pacientes_ordenes'],
      },
    });
    window.history.replaceState({}, '', '/recepcion/nueva-orden');

    render(<App />);
    await screen.findByRole('heading', { name: 'Nueva orden' });

    const nav = screen.getByRole('navigation', { name: 'Menú principal' });
    const enlaces = Array.from(nav.querySelectorAll('a, span')).map((el) => el.textContent);

    expect(enlaces).toContain('Pacientes');
    expect(enlaces.some((t) => t?.includes('Cobro'))).toBe(true);
    expect(nav.querySelectorAll('a').length).toBe(2);
  });

  it('CP-7.2-N · impide crear usuario duplicado "recepcion1" y exige rol obligatorio sin registrar la cuenta', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === '/auth/sesion') return { data: SESION_ADMIN };
      if (url === '/accesos/sucursales') return { data: { sucursales: [{ id: 10, name: 'Matriz Centro' }], empleados: [] } };
      throw new Error(`GET inesperado: ${url}`);
    });
    vi.mocked(api.post).mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 409,
        data: { error: { statusCode: 409, tipo: 'UsuarioYaExisteError', mensaje: 'Ya existe una cuenta con ese usuario' } },
      },
    });
    window.history.replaceState({}, '', '/administracion/usuarios/nuevo');

    render(<App />);
    await screen.findByRole('heading', { name: 'Nuevo usuario' });

    // Paso 2a: capturar "recepcion1" dejando el rol personalizado sin seleccionar.
    llenarCampo('Nombre completo', 'Ana Recepción');
    llenarCampo('Usuario', 'recepcion1');
    llenarCampo('Contraseña', 'Recep2026Segura!');
    llenarCampo('Confirmar contraseña', 'Recep2026Segura!');
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(await screen.findByText('Selecciona un rol.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    // Paso 2b: al seleccionar rol con usuario duplicado "recepcion1", notifica que ya está en uso.
    llenarCampo(/^Rol/, String(ROL_RECEPCIONISTA.id));
    llenarCampo('Sucursal', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una cuenta con ese usuario');
  });

  it('CP-7.2-N (validación simultánea en interfaz) · al capturar "recepcion1" sin rol notifica tanto usuario en uso como rol obligatorio', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === '/auth/sesion') return { data: SESION_ADMIN };
      if (url === '/accesos/sucursales') return { data: { sucursales: [{ id: 10, name: 'Matriz Centro' }], empleados: [] } };
      // Precondición: "recepcion1" ya existe.
      if (url === '/users') return { data: { total: 1, activos: 1, usuarios: [USUARIO_RECEPCION_1] } };
      throw new Error(`GET inesperado: ${url}`);
    });
    window.history.replaceState({}, '', '/administracion/usuarios/nuevo');

    render(<App />);
    await screen.findByRole('heading', { name: 'Nuevo usuario' });

    llenarCampo('Nombre completo', 'Ana Recepción');
    llenarCampo('Usuario', 'recepcion1');
    llenarCampo('Contraseña', 'Recep2026Segura!');
    llenarCampo('Confirmar contraseña', 'Recep2026Segura!');
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(await screen.findByText('Selecciona un rol.')).toBeInTheDocument();
    expect(screen.getByText(/ya está en uso|Ya existe/i)).toBeInTheDocument();
  });
});
