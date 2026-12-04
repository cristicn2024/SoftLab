import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RolesPage from '../RolesPage';
import { SESION } from '../../compartido/sesion';
import {
  actualizarRol,
  crearRol,
  listarAuditoria,
  listarPermisos,
  listarRoles,
  type ModuloPermisos,
  type Rol,
} from '../../services/roles';

vi.mock('../../services/roles', () => ({
  listarRoles: vi.fn(),
  listarPermisos: vi.fn(),
  listarAuditoria: vi.fn(),
  crearRol: vi.fn(),
  actualizarRol: vi.fn(),
}));

const rolQuimico: Rol = {
  id: 1,
  name: 'Químico analista',
  isSystem: false,
  userCount: 3,
  permissions: ['resultados.captura'],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const catalogo: ModuloPermisos[] = [
  {
    module: 'Catálogo',
    submodules: [
      {
        key: 'catalogo.estudios_rangos',
        label: 'Estudios y rangos',
        description: 'Administrar estudios, perfiles y rangos de referencia.',
      },
    ],
  },
  {
    module: 'Resultados',
    submodules: [
      {
        key: 'resultados.captura',
        label: 'Captura de resultados',
        description: 'Capturar valores de resultados de los estudios.',
      },
    ],
  },
];

describe('HU 7.1 · pantalla de roles y permisos', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Desde la HU 7.5 SESION se llena al iniciar sesión; aquí se simula a la administradora.
    SESION.rol = 'Administradora';
    vi.mocked(listarRoles).mockResolvedValue([rolQuimico]);
    vi.mocked(listarPermisos).mockResolvedValue(catalogo);
    vi.mocked(listarAuditoria).mockResolvedValue([]);
  });

  it('lista los roles del laboratorio con su número de usuarios', async () => {
    render(<RolesPage />);

    expect(
      await screen.findByRole('button', { name: /Químico analista/ }),
    ).toHaveTextContent('3 usuarios');
    expect(screen.getByText('El historial se conserva en cada cambio.')).toBeInTheDocument();
  });

  it('valida nombre obligatorio y al menos un permiso antes de guardar', async () => {
    render(<RolesPage />);
    await screen.findByRole('button', { name: /Químico analista/ });

    fireEvent.click(screen.getByRole('button', { name: 'Crear / editar rol' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('El nombre del rol es obligatorio');
    expect(crearRol).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nombre del rol/), {
      target: { value: 'Auditor de calidad' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Selecciona al menos un permiso');
    expect(crearRol).not.toHaveBeenCalled();
  });

  it('crea un rol con los permisos marcados y muestra la confirmación', async () => {
    vi.mocked(crearRol).mockResolvedValue({
      ...rolQuimico,
      id: 2,
      name: 'Analista Clínico',
      userCount: 0,
      permissions: ['resultados.captura'],
      message: 'Rol creado correctamente',
      affectedUsers: 0,
    });

    render(<RolesPage />);
    await screen.findByRole('button', { name: /Químico analista/ });

    fireEvent.click(screen.getByRole('button', { name: 'Crear / editar rol' }));
    fireEvent.change(screen.getByLabelText(/Nombre del rol/), {
      target: { value: 'Analista Clínico' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    await waitFor(() =>
      expect(crearRol).toHaveBeenCalledWith({
        name: 'Analista Clínico',
        permissions: ['resultados.captura'],
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Rol creado correctamente');
    expect(listarRoles).toHaveBeenCalledTimes(2);
  });

  it('edita un rol existente y avisa a cuántos usuarios se aplica', async () => {
    vi.mocked(actualizarRol).mockResolvedValue({
      ...rolQuimico,
      permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
      message: 'Rol actualizado. El cambio se aplicó a 3 usuario(s)',
      affectedUsers: 3,
    });

    render(<RolesPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Químico analista/ }));

    expect(screen.getByText(/3 usuarios con este rol/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Estudios y rangos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    await waitFor(() =>
      expect(actualizarRol).toHaveBeenCalledWith(1, {
        name: 'Químico analista',
        permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('3 usuario(s)');
  });

  it('muestra el error del servidor y conserva el formulario abierto', async () => {
    vi.mocked(crearRol).mockRejectedValue({
      response: {
        data: {
          error: { mensaje: 'Ya existe un rol con ese nombre en este laboratorio' },
        },
      },
    });

    render(<RolesPage />);
    await screen.findByRole('button', { name: /Químico analista/ });

    fireEvent.click(screen.getByRole('button', { name: 'Crear / editar rol' }));
    fireEvent.change(screen.getByLabelText(/Nombre del rol/), {
      target: { value: 'Químico analista' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe un rol con ese nombre en este laboratorio',
    );
    expect(screen.getByLabelText(/Nombre del rol/)).toHaveValue('Químico analista');
  });

  it('muestra juntos los problemas del formulario y detecta el nombre repetido sin llamar al servidor', async () => {
    render(<RolesPage />);
    await screen.findByRole('button', { name: /Químico analista/ });

    fireEvent.click(screen.getByRole('button', { name: 'Crear / editar rol' }));
    fireEvent.change(screen.getByLabelText(/Nombre del rol/), { target: { value: '  QUIMICO   analista ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Ya existe un rol con ese nombre en este laboratorio');
    expect(alerta).toHaveTextContent('Selecciona al menos un permiso');
    expect(crearRol).not.toHaveBeenCalled();
  });

  it('consulta el historial de cambios bajo demanda', async () => {
    vi.mocked(listarAuditoria).mockResolvedValue([
      {
        id: 1,
        userName: 'Laura Méndez',
        action: 'update',
        before: { name: 'Químico analista', permissions: ['resultados.captura'] },
        after: {
          name: 'Químico analista',
          permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
        },
        createdAt: '2026-12-01T11:00:00.000Z',
        role: { id: 1, name: 'Químico analista' },
      },
    ]);

    render(<RolesPage />);
    await screen.findByRole('button', { name: /Químico analista/ });
    fireEvent.click(screen.getByRole('button', { name: 'Ver historial' }));

    expect(await screen.findByText(/Edición · Químico analista/)).toBeInTheDocument();
    expect(listarAuditoria).toHaveBeenCalledTimes(1);
  });
});
