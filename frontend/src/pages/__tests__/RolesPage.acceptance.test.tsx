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
 * Pruebas de aceptación de la interfaz de la HU 7.1.
 * Cada bloque describe un criterio de aceptación de docs/HU-7.1.md.
 */

const catalogo: ModuloPermisos[] = [
  {
    module: 'Recepción',
    submodules: [
      {
        key: 'recepcion.pacientes_ordenes',
        label: 'Pacientes y órdenes',
        description: 'Registrar pacientes, crear órdenes y consultar su estado.',
      },
    ],
  },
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

const rolAdministradora: Rol = {
  id: 1,
  name: 'Administradora',
  isSystem: true,
  userCount: 1,
  permissions: ['administracion.usuarios_roles'],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const rolQuimico: Rol = {
  id: 3,
  name: 'Químico analista',
  isSystem: false,
  userCount: 3,
  permissions: ['resultados.captura'],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

async function esperarListado() {
  await screen.findByRole('button', { name: /Químico analista/ });
}

function abrirFormulario() {
  fireEvent.click(screen.getByRole('button', { name: 'Crear / editar rol' }));
}

function escribirNombre(valor: string) {
  fireEvent.change(screen.getByLabelText(/Nombre del rol/), { target: { value: valor } });
}

describe('HU 7.1 · criterios de aceptación de la pantalla de roles', () => {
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

  describe('CA 1 · crear un rol personalizado', () => {
    it('lista los roles del laboratorio con el conteo real de usuarios', async () => {
      render(<RolesPage />);

      expect(await screen.findByRole('button', { name: /Químico analista/ })).toHaveTextContent(
        '3 usuarios',
      );
      expect(screen.getByRole('button', { name: /Administradora/ })).toHaveTextContent('1 usuario');
      expect(screen.getByText('El historial se conserva en cada cambio.')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Crea roles con el nombre de tus puestos reales y elige exactamente qué puede hacer cada uno',
        ),
      ).toBeInTheDocument();
    });

    it('crea un rol con nombre libre y permisos marcados, muestra confirmación y recarga la lista', async () => {
      const guardado: RolGuardado = {
        ...rolQuimico,
        id: 9,
        name: 'Analista Clínico',
        userCount: 0,
        permissions: ['recepcion.pacientes_ordenes', 'resultados.captura'],
        message: 'Rol creado correctamente',
        affectedUsers: 0,
      };
      vi.mocked(crearRol).mockResolvedValue(guardado);

      render(<RolesPage />);
      await esperarListado();
      abrirFormulario();

      expect(screen.getByRole('heading', { name: 'Nuevo rol' })).toBeInTheDocument();
      expect(
        screen.getByText('Nombre libre: usa el de tu puesto real'),
      ).toBeInTheDocument();

      escribirNombre('Analista Clínico');
      fireEvent.click(screen.getByRole('checkbox', { name: /Pacientes y órdenes/ }));
      fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

      await waitFor(() =>
        expect(crearRol).toHaveBeenCalledWith({
          name: 'Analista Clínico',
          permissions: ['recepcion.pacientes_ordenes', 'resultados.captura'],
        }),
      );
      expect(await screen.findByRole('status')).toHaveTextContent('Rol creado correctamente');
      expect(listarRoles).toHaveBeenCalledTimes(2);
      expect(actualizarRol).not.toHaveBeenCalled();
    });
  });

  describe('CA 2 · editar permisos y propagar el cambio', () => {
    it('carga el rol seleccionado, avisa a cuántos usuarios afecta y guarda sobre el mismo rol', async () => {
      vi.mocked(actualizarRol).mockResolvedValue({
        ...rolQuimico,
        permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
        message: 'Rol actualizado. El cambio se aplicó a 3 usuario(s)',
        affectedUsers: 3,
      });

      render(<RolesPage />);
      await esperarListado();
      fireEvent.click(screen.getByRole('button', { name: /Químico analista/ }));

      expect(screen.getByRole('heading', { name: 'Editar rol' })).toBeInTheDocument();
      expect(screen.getByLabelText(/Nombre del rol/)).toHaveValue('Químico analista');
      expect(screen.getByRole('checkbox', { name: /Captura de resultados/ })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: /Estudios y rangos/ })).not.toBeChecked();
      expect(
        screen.getByText('Al guardar, el cambio se aplica de inmediato a los 3 usuarios con este rol.'),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('checkbox', { name: /Estudios y rangos/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

      await waitFor(() =>
        expect(actualizarRol).toHaveBeenCalledWith(3, {
          name: 'Químico analista',
          permissions: ['resultados.captura', 'catalogo.estudios_rangos'],
        }),
      );
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Rol actualizado. El cambio se aplicó a 3 usuario(s)',
      );
      expect(crearRol).not.toHaveBeenCalled();
      expect(listarRoles).toHaveBeenCalledTimes(2);
    });
  });

  describe('CA 3 · validaciones de datos (caso negativo)', () => {
    it('exige un nombre obligatorio y conserva el formulario abierto', async () => {
      render(<RolesPage />);
      await esperarListado();
      abrirFormulario();

      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('El nombre del rol es obligatorio');

      escribirNombre('   ');
      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('El nombre del rol es obligatorio');

      expect(screen.getByRole('heading', { name: 'Nuevo rol' })).toBeInTheDocument();
      expect(crearRol).not.toHaveBeenCalled();
    });

    it('exige que el nombre tenga entre 2 y 60 caracteres', async () => {
      render(<RolesPage />);
      await esperarListado();
      abrirFormulario();

      escribirNombre('A');
      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('entre 2 y 60 caracteres');
      expect(crearRol).not.toHaveBeenCalled();
    });

    it('exige al menos un permiso seleccionado', async () => {
      render(<RolesPage />);
      await esperarListado();
      abrirFormulario();

      escribirNombre('Auditor de calidad');
      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Selecciona al menos un permiso');
      expect(crearRol).not.toHaveBeenCalled();
    });

    it('muestra el rechazo del servidor por nombre duplicado y conserva los datos capturados', async () => {
      vi.mocked(crearRol).mockRejectedValue({
        response: {
          data: {
            error: { mensaje: 'Ya existe un rol con ese nombre en este laboratorio' },
          },
        },
      });

      render(<RolesPage />);
      await esperarListado();
      abrirFormulario();
      escribirNombre('Químico analista');
      fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Ya existe un rol con ese nombre en este laboratorio',
      );
      expect(screen.getByLabelText(/Nombre del rol/)).toHaveValue('Químico analista');
      expect(screen.getByRole('checkbox', { name: /Captura de resultados/ })).toBeChecked();
      expect(screen.getByRole('heading', { name: 'Nuevo rol' })).toBeInTheDocument();
    });
  });

  describe('criterios de interfaz complementarios', () => {
    it('muestra el estado de carga mientras espera los datos', () => {
      vi.mocked(listarRoles).mockReturnValue(new Promise<Rol[]>(() => {}));
      vi.mocked(listarPermisos).mockReturnValue(new Promise<ModuloPermisos[]>(() => {}));

      render(<RolesPage />);

      expect(screen.getByText('Cargando roles…')).toBeInTheDocument();
    });

    it('muestra el estado vacío con la acción para crear el primer rol', async () => {
      vi.mocked(listarRoles).mockResolvedValue([]);

      render(<RolesPage />);

      expect(
        await screen.findByText('Aún no hay roles personalizados en este laboratorio.'),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Crear el primer rol' }));
      expect(screen.getByRole('heading', { name: 'Nuevo rol' })).toBeInTheDocument();
    });

    it('muestra el error de carga y permite reintentar', async () => {
      vi.mocked(listarRoles).mockRejectedValueOnce({
        response: { data: { error: { mensaje: 'No se pudo conectar con el servidor' } } },
      });

      render(<RolesPage />);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No se pudo conectar con el servidor',
      );
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByRole('button', { name: /Químico analista/ })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('impide el doble envío mientras guarda', async () => {
      let resolver: (valor: RolGuardado) => void = () => {};
      vi.mocked(crearRol).mockReturnValue(
        new Promise<RolGuardado>(resolve => {
          resolver = resolve;
        }),
      );

      render(<RolesPage />);
      await esperarListado();
      abrirFormulario();
      escribirNombre('Auditor de calidad');
      fireEvent.click(screen.getByRole('checkbox', { name: /Captura de resultados/ }));

      fireEvent.click(screen.getByRole('button', { name: 'Guardar rol' }));
      const botonGuardando = await screen.findByRole('button', { name: 'Guardando…' });
      expect(botonGuardando).toBeDisabled();

      fireEvent.click(botonGuardando);
      expect(crearRol).toHaveBeenCalledTimes(1);

      resolver({
        ...rolQuimico,
        id: 10,
        name: 'Auditor de calidad',
        userCount: 0,
        permissions: ['resultados.captura'],
        message: 'Rol creado correctamente',
        affectedUsers: 0,
      });
      expect(await screen.findByRole('status')).toHaveTextContent('Rol creado correctamente');
    });

    it('consulta y muestra el historial de cambios con valores anteriores y nuevos', async () => {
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
          role: { id: 3, name: 'Químico analista' },
        },
      ]);

      render(<RolesPage />);
      await esperarListado();
      fireEvent.click(screen.getByRole('button', { name: 'Ver historial' }));

      expect(await screen.findByText(/Edición · Químico analista/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Valor anterior' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Valor nuevo' })).toBeInTheDocument();
      expect(listarAuditoria).toHaveBeenCalledTimes(1);
    });

    it('oculta las acciones de edición para usuarios sin permiso de administración', async () => {
      SESION.rol = 'Recepcionista';

      render(<RolesPage />);
      await esperarListado();

      expect(screen.queryByRole('button', { name: 'Crear / editar rol' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Ver historial' })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Químico analista/ }));
      expect(screen.queryByRole('heading', { name: 'Editar rol' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Nuevo rol' })).not.toBeInTheDocument();
    });
  });
});
