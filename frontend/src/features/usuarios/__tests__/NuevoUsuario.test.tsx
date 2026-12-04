import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../compartido/api'
import { listarRoles } from '../../../services/roles'
import PaginaNuevoUsuario from '../PaginaNuevoUsuario'
import PaginaUsuarios from '../PaginaUsuarios'
import { validarFormulario } from '../formatoUsuarios'

vi.mock('../../../compartido/api', async (original) => {
  const real = await original<typeof import('../../../compartido/api')>()
  return { ...real, api: { get: vi.fn(), post: vi.fn() } }
})
vi.mock('../../../services/roles', () => ({ listarRoles: vi.fn() }))

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)
const roles = vi.mocked(listarRoles)

const ROLES = [
  { id: 5, name: 'Administradora', isSystem: true, userCount: 1, permissions: ['administracion.usuarios_roles'], createdAt: '', updatedAt: '' },
  { id: 6, name: 'Cajero', isSystem: false, userCount: 0, permissions: ['recepcion.pacientes_ordenes'], createdAt: '', updatedAt: '' },
]
const SUCURSALES = [
  { id: 10, name: 'Clínica Central' },
  { id: 20, name: 'Clínica Norte' },
]
const CREADO = {
  id: 100,
  fullName: 'Mariana Torres Soto',
  username: 'mariana.torres',
  email: 'mariana.torres@lab.demo',
  role: 'receptionist',
  roleName: 'Cajero',
  branchName: 'Clínica Central',
  isActive: true,
  lastLoginAt: null,
  deactivatedAt: null,
}

function abrir() {
  return render(
    <MemoryRouter initialEntries={['/administracion/usuarios/nuevo']}>
      <Routes>
        <Route path="/administracion/usuarios/nuevo" element={<PaginaNuevoUsuario />} />
        <Route path="/administracion/usuarios" element={<PaginaUsuarios />} />
      </Routes>
    </MemoryRouter>,
  )
}

function llenar(etiqueta: string, valor: string) {
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
}

describe('HU 7.2 · Creación de usuarios y asignación de roles', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    roles.mockResolvedValue(ROLES)
    get.mockImplementation(async (url: string) => {
      if (url === '/accesos/sucursales') return { data: { sucursales: SUCURSALES, empleados: [] } }
      // Antes de crear, ya existe la cuenta "recepcion1"; después, la lista trae la nueva.
      if (post.mock.calls.length === 0) return { data: { total: 1, activos: 1, usuarios: [{ ...CREADO, id: 7, username: 'recepcion1' }] } }
      return { data: { total: 1, activos: 1, usuarios: [CREADO] } }
    })
  })

  it('ofrece los roles personalizados y crea la cuenta con el rol y la sucursal elegidos', async () => {
    post.mockResolvedValue({ data: CREADO })
    abrir()
    await screen.findByRole('heading', { name: 'Nuevo usuario' })
    // Todas las sucursales del laboratorio, no solo la de la sesión del administrador.
    expect(await screen.findByRole('option', { name: 'Clínica Norte' })).toBeTruthy()

    llenar('Nombre completo', 'Mariana Torres Soto')
    llenar('Usuario', 'Mariana.Torres')
    llenar('Contraseña', 'Lab2026Segura')
    llenar('Confirmar contraseña', 'Lab2026Segura')
    llenar('Rol', '6')
    llenar('Sucursal', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }))

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post.mock.calls[0][0]).toBe('/users')
    expect(post.mock.calls[0][1]).toEqual({
      nombre: 'Mariana Torres Soto',
      usuario: 'mariana.torres',
      clave: 'Lab2026Segura',
      roleId: 6,
      branchId: 10,
    })
    expect(await screen.findByText(/Usuario creado · mariana\.torres/)).toBeTruthy()
    expect(screen.getByText(/También puede entrar con el correo/)).toBeTruthy()
    expect(screen.getByText('Cajero')).toBeTruthy()
  })

  it('avisa a la vez que el usuario ya existe y que falta el rol (CP-7.2-N)', async () => {
    abrir()
    await screen.findByRole('heading', { name: 'Nuevo usuario' })
    await screen.findByRole('option', { name: 'Clínica Norte' })

    llenar('Nombre completo', 'Otra Persona')
    llenar('Usuario', 'Recepcion1')
    llenar('Contraseña', 'Lab2026Segura')
    llenar('Confirmar contraseña', 'Lab2026Segura')
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }))

    expect(await screen.findByText('Ya existe una cuenta con ese usuario.')).toBeTruthy()
    expect(screen.getByText('Selecciona un rol.')).toBeTruthy()
    expect(post).not.toHaveBeenCalled()
  })

  it('no envía nada si faltan datos o las contraseñas no coinciden', async () => {
    abrir()
    await screen.findByRole('heading', { name: 'Nuevo usuario' })

    llenar('Contraseña', 'Lab2026Segura')
    llenar('Confirmar contraseña', 'otra-cosa-123')
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }))

    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy()
    expect(screen.getByText('Selecciona un rol.')).toBeTruthy()
    expect(post).not.toHaveBeenCalled()
  })

  it('un rol de administración no pide sucursal', async () => {
    abrir()
    await screen.findByRole('heading', { name: 'Nuevo usuario' })
    expect(screen.getByLabelText('Sucursal')).toBeTruthy()
    llenar('Rol', '5')
    expect(screen.queryByLabelText('Sucursal')).toBeNull()
    expect(screen.getByText(/opera en todas las sucursales/)).toBeTruthy()
  })

  it('muestra el mensaje del servidor si el usuario ya existe', async () => {
    post.mockRejectedValue(
      Object.assign(new Error('x'), {
        isAxiosError: true,
        response: { status: 409, data: { error: { statusCode: 409, tipo: 'UsuarioYaExisteError', mensaje: 'Ya existe una cuenta con ese usuario' } } },
      }),
    )
    abrir()
    await screen.findByRole('heading', { name: 'Nuevo usuario' })
    llenar('Nombre completo', 'Mariana Torres Soto')
    llenar('Usuario', 'mariana.torres')
    llenar('Contraseña', 'Lab2026Segura')
    llenar('Confirmar contraseña', 'Lab2026Segura')
    llenar('Rol', '6')
    llenar('Sucursal', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }))
    expect(await screen.findByText('Ya existe una cuenta con ese usuario')).toBeTruthy()
  })

  it('la validación pide sucursal solo cuando el rol no es de administración', () => {
    const base = { nombre: 'Ana Pérez', usuario: 'ana.perez', clave: 'Lab2026Segura', confirmar: 'Lab2026Segura', roleId: '6', branchId: '' }
    expect(validarFormulario(base, false).branchId).toBeTruthy()
    expect(validarFormulario(base, true)).toEqual({})
  })
})
