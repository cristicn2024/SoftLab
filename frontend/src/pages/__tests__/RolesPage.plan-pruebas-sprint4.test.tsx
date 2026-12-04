import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  type RolGuardado,
} from '../../services/roles';

vi.mock('../../services/roles', () => ({
  listarRoles: vi.fn(),
  listarPermisos: vi.fn(),
  listarAuditoria: vi.fn(),
  crearRol: vi.fn(),
  actualizarRol: vi.fn(),
}));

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

const catalogo: ModuloPermisos[] = [
  {
    module: 'Recepción',
    submodules: [
      {
        key: ORDENES,
        label: 'Pacientes y órdenes',
        description: 'Registrar pacientes, crear órdenes y consultar su estado.',
      },
    ],
  },
  {
    module: 'Catálogo',
    submodules: [
      {
        key: CATALOGO,
        label: 'Estudios y rangos',
        description: 'Administrar estudios, perfiles y rangos de referencia.',
      },
    ],
  },
  {
    module: 'Resultados',
    submodules: [
      {
        key: CAPTURA,
        label: 'Captura de resultados',
        description: 'Capturar valores de resultados de los estudios.',
      },
    ],
  },
];

const rolAdministradora: Rol = {
  id: 1,
  name: 'Administradora',
  isSystem: true,
  userCount: 1,
  permissions: ['administracion.usuarios_roles'],
  createdAt: '2026-12-03T10:00:00.000Z',
  updatedAt: '2026-12-03T10:00:00.000Z',
};

const rolQuimico: Rol = {
  id: 2,
  name: 'Químico Analista',
  isSystem: false,
  userCount: 0,
  permissions: [ORDENES, CAPTURA],
  createdAt: '2026-12-03T10:05:00.000Z',
  updatedAt: '2026-12-03T10:05:00.000Z',
};

const rolQuimicoAsignado: Rol = { ...rolQuimico, userCount: 1 };

function abrirFormulario() {
  fireEvent.click(screen.getByRole('button', { name: 'Crear / editar rol' }));
}

function escribirNombre(valor: string) {
  fireEvent.change(screen.getByLabelText(/Nombre del rol/), { target: { value: valor } });
}

async function esperarAdministradora() {
  await screen.findByRole('button', { name: /Administradora/ });
}

describe('Plan de pruebas Sprint 4 · HU 7.1 (interfaz)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    SESION.rol = 'Administradora';
    vi.mocked(listarRoles).mockResolvedValue([rolAdministradora, rolQuimico]);
    vi.mocked(listarPermisos).mockResolvedValue(catalogo);
    vi.mocked(listarAuditoria).mockResolvedValue([]);
  });

  afterEach(() => {
    SESION.rol = 'Administradora';
  });

  it('CP-7.1-H · crea "Químico Analista" con Órdenes y Captura y lo deja disponible', async () => {
    // Precondición: no existe un rol llamado "Químico Analista".
    vi.mocked(listarRoles)
      .mockResolvedValueOnce([rolAdministradora])
      .mockResolvedValue([rolAdministradora, rolQuimico]);
    vi.mocked(crearRol).mockResolvedValue({
      ...rolQuimico,
      message: 'Rol creado correctamente',
      affectedUsers: 0,
    } satisfies RolGuardado);

    render(<RolesPage />);
    await esperarAdministradora();
    expect(screen.queryByRole('button', { name: /Químico Analista/ })).not.toBeInTheDocument();

    // Paso 1: seleccionar crear nuevo rol.
    abrirFormulario();
    expect(screen.getByRole('heading', { name: 'Nuevo rol' })).toBeInTheDocument();

    // Paso 2: capturar el nombre y marcar únicamente Órdenes y Captura de Resultados.
    escribirNombre('Químico Analista');
    fireEvent.click(screen.getByRole('checkbox', { name: /Pacientes y órdenes/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));
    expect(screen.getByRole('checkbox', { name: /Estudios y rangos/ })).not.toBeChecked();

    // Paso 3: guardar el rol.
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    await waitFor(() =>
      expect(crearRol).toHaveBeenCalledWith({
        name: 'Químico Analista',
        permissions: [ORDENES, CAPTURA],
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Rol creado correctamente');

    // El rol queda disponible para asignarse al personal (0 usuarios por ahora).
    const rolListado = await screen.findByRole('button', { name: /Químico Analista/ });
    expect(rolListado).toHaveTextContent('0 usuarios');
    expect(actualizarRol).not.toHaveBeenCalled();
  });

  it('CP-7.1-H · edita el rol asignado agregando Catálogo y avisa la propagación', async () => {
    // Paso 3: el rol ya fue asignado a un usuario de prueba (HU 7.2).
    vi.mocked(listarRoles).mockResolvedValue([rolAdministradora, rolQuimicoAsignado]);
    vi.mocked(actualizarRol).mockResolvedValue({
      ...rolQuimicoAsignado,
      permissions: [ORDENES, CAPTURA, CATALOGO],
      message: 'Rol actualizado. El cambio se aplicó a 1 usuario(s)',
      affectedUsers: 1,
    });

    render(<RolesPage />);
    await esperarAdministradora();

    // Paso 4: editar el rol agregando "Catálogo de Estudios".
    fireEvent.click(screen.getByRole('button', { name: /Químico Analista/ }));
    expect(screen.getByRole('heading', { name: 'Editar rol' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del rol/)).toHaveValue('Químico Analista');
    expect(screen.getByRole('checkbox', { name: /Pacientes y órdenes/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Captura de resultados/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Estudios y rangos/ })).not.toBeChecked();
    expect(
      screen.getByText('Al guardar, el cambio se aplica de inmediato al usuario con este rol.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /Estudios y rangos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    await waitFor(() =>
      expect(actualizarRol).toHaveBeenCalledWith(rolQuimico.id, {
        name: 'Químico Analista',
        permissions: [ORDENES, CAPTURA, CATALOGO],
      }),
    );

    // El cambio se aplica automáticamente a los usuarios con ese rol.
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Rol actualizado. El cambio se aplicó a 1 usuario(s)',
    );
    expect(screen.getByRole('checkbox', { name: /Estudios y rangos/ })).toBeChecked();
    expect(crearRol).not.toHaveBeenCalled();
  });

  it('CP-7.1-N · rechaza nombre vacío, nombre duplicado y falta de permisos sin crear el rol', async () => {
    // Precondición: existe el rol "Químico Analista".
    vi.mocked(crearRol).mockRejectedValue({
      response: {
        data: {
          error: { mensaje: 'Ya existe un rol con ese nombre en este laboratorio' },
        },
      },
    });

    render(<RolesPage />);
    await esperarAdministradora();
    abrirFormulario();

    // Paso 2a: nombre vacío sin permisos.
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('El nombre del rol es obligatorio');

    escribirNombre('   ');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('El nombre del rol es obligatorio');

    // Paso 2b: nombre existente sin ningún permiso: se avisan los dos problemas juntos (BUG-S4-06).
    escribirNombre('Químico Analista');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Selecciona al menos un permiso');
    expect(alerta).toHaveTextContent('Ya existe un rol con ese nombre en este laboratorio');

    // Paso 2c: nombre existente con un permiso: se detecta antes de enviar.
    fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe un rol con ese nombre en este laboratorio',
    );

    // No se crea el rol y el formulario conserva lo capturado.
    expect(crearRol).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Nuevo rol' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del rol/)).toHaveValue('Químico Analista');
    expect(screen.getByRole('checkbox', { name: /Captura de resultados/ })).toBeChecked();
    expect(screen.getAllByRole('button', { name: /Químico Analista/ })).toHaveLength(1);
  });
});
