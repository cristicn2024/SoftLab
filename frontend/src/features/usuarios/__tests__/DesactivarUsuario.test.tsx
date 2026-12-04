import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../compartido/api'
import PaginaDesactivarUsuario from '../PaginaDesactivarUsuario'
import { LoginPage } from '../../../pages/LoginPage'
import { SesionContext } from '../../../compartido/sesionContext'
import PaginaUsuarios from '../PaginaUsuarios'

vi.mock('../../../compartido/api', async (original) => {
  const real = await original<typeof import('../../../compartido/api')>()
  return { ...real, api: { get: vi.fn(), post: vi.fn() } }
})

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)

const PABLO = {
  id: 3,
  fullName: 'Pablo Ríos',
  username: 'pablo.rios',
  email: 'pablo.rios@lab.demo',
  role: 'receptionist',
  branchName: 'Clínica Norte',
  isActive: true,
  lastLoginAt: null,
  deactivatedAt: null,
  createdAt: '2025-03-03T17:00:00.000Z',
  deactivatedBy: null,
  deactivationReason: null,
  accionesRegistradas: 1284,
  historial: [],
}

function errorDeApi(tipo: string, mensaje: string) {
  return Object.assign(new Error(mensaje), {
    isAxiosError: true,
    response: { status: 403, data: { error: { statusCode: 403, tipo, mensaje } } },
  })
}

function abrir(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/administracion/usuarios" element={<PaginaUsuarios />} />
        <Route path="/administracion/usuarios/:idUsuario/desactivar" element={<PaginaDesactivarUsuario />} />
        <Route
          path="/login"
          element={
            <SesionContext.Provider value={{ sesion: null, cargando: false, establecer: () => {} }}>
              <LoginPage />
            </SesionContext.Provider>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('HU 7.6 · Desactivación de usuarios', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('muestra la ficha de la cuenta y exige motivo antes de desactivar', async () => {
    get.mockResolvedValue({ data: PABLO })
    abrir('/administracion/usuarios/3/desactivar')

    expect(await screen.findByText('Pablo Ríos ya no podrá iniciar sesión')).toBeInTheDocument()
    expect(screen.getByText('1,284')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar usuario' }))
    expect(await screen.findByText('El motivo es obligatorio.')).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })

  it('desactiva con motivo y regresa a la lista con la cuenta inactiva', async () => {
    get.mockImplementation((url: string) => {
      if (url === '/users/3') return Promise.resolve({ data: PABLO })
      return Promise.resolve({ data: { total: 1, activos: 0, usuarios: [{ ...PABLO, isActive: false }] } })
    })
    post.mockResolvedValue({ data: { ...PABLO, isActive: false } })
    abrir('/administracion/usuarios/3/desactivar')

    fireEvent.change(await screen.findByLabelText('Motivo'), { target: { value: 'Dejó de laborar en el laboratorio' } })
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar usuario' }))

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/users/3/deactivate', { reason: 'Dejó de laborar en el laboratorio' }, expect.anything()),
    )
    expect(await screen.findByText('Usuario desactivado · pablo.rios')).toBeInTheDocument()
    expect(screen.getByText('Inactivo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reactivar' })).toBeInTheDocument()
  })

  it('el inicio de sesión avisa que la cuenta fue desactivada', async () => {
    const mensaje = 'Esta cuenta fue desactivada. Si es un error, contacta al administrador del laboratorio.'
    post.mockRejectedValue(errorDeApi('UnauthorizedException', mensaje))
    abrir('/login')

    fireEvent.change(screen.getByLabelText('Usuario o correo electrónico'), { target: { value: 'pablo.rios@santalucia.demo' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'softlab2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect(await screen.findByText(mensaje)).toBeInTheDocument()
  })
})
