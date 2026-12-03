import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConUsuario } from '../../../test/usuario'
import PaginaAccesoSucursales from '../PaginaAccesoSucursales'
import { guardarAsignacion, obtenerAccesos } from '../servicio'
import type { ListaAccesos } from '../tipos'

vi.mock('../servicio', () => ({ obtenerAccesos: vi.fn(), guardarAsignacion: vi.fn() }))

// La sesión de pruebas es Laura Méndez (id 2) trabajando en la sucursal 10.
function lista(): ListaAccesos {
  return {
    sucursales: [
      { id: 10, name: 'Clínica Central' },
      { id: 20, name: 'Clínica Norte' },
      { id: 30, name: 'Clínica Sur' },
    ],
    empleados: [
      { id: 3, nombre: 'Carlos Ibarra', correo: 'carlos@example.com', rol: 'Recepción', activo: true, principalId: 10, sucursalIds: [10] },
      { id: 5, nombre: 'Daniela Soto', correo: 'daniela@example.com', rol: 'Recepción', activo: false, principalId: null, sucursalIds: [] },
      { id: 2, nombre: 'Laura Méndez', correo: 'laura@example.com', rol: 'Administración', activo: true, principalId: 10, sucursalIds: [10, 20] },
    ],
  }
}

function fila(nombre: string) {
  return screen.getByRole('row', { name: new RegExp(nombre) })
}

describe('HU 7.3 · Acceso por sucursal', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(obtenerAccesos).mockResolvedValue(lista())
  })

  it('muestra en qué sucursales puede operar cada empleado', async () => {
    renderConUsuario(<PaginaAccesoSucursales />)
    await screen.findByRole('heading', { name: 'Acceso por sucursal' })

    const sucursalesDeLaura = within(fila('Laura Méndez')).getByRole('list', { name: 'Sucursales de Laura Méndez' })
    expect(within(sucursalesDeLaura).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Clínica Central · principal',
      'Clínica Norte',
    ])
    expect(within(fila('Daniela Soto')).getByText('Sin acceso · no puede iniciar sesión')).toBeInTheDocument()
    expect(within(fila('Daniela Soto')).getByText('Cuenta inactiva')).toBeInTheDocument()
    expect(screen.getByText(/Mostrando 3 de 3 empleados/)).toBeInTheDocument()
  })

  it('asigna varias sucursales con una principal y actualiza la tabla', async () => {
    vi.mocked(guardarAsignacion).mockResolvedValue({ ...lista().empleados[0], principalId: 20, sucursalIds: [20, 10] })
    renderConUsuario(<PaginaAccesoSucursales />)

    fireEvent.click(await screen.findByRole('button', { name: 'Editar acceso de Carlos Ibarra' }))
    const guardar = screen.getByRole('button', { name: 'Guardar acceso' })
    expect(guardar).toBeDisabled()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Clínica Norte' }))
    expect(screen.getByText('Al iniciar sesión elegirá en cuál de estas sucursales va a trabajar.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Marcar Clínica Norte como principal' }))
    fireEvent.click(guardar)

    await waitFor(() => expect(guardarAsignacion).toHaveBeenCalledWith(3, { sucursalIds: [10, 20], principalId: 20 }))
    expect(await screen.findByText('Acceso de Carlos Ibarra actualizado.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar acceso' })).not.toBeInTheDocument()
    const chips = within(fila('Carlos Ibarra')).getAllByRole('listitem').map((li) => li.textContent)
    expect(chips).toEqual(['Clínica Norte · principal', 'Clínica Central'])
  })

  it('advierte que sin sucursales el empleado no podrá iniciar sesión', async () => {
    vi.mocked(guardarAsignacion).mockResolvedValue({ ...lista().empleados[0], principalId: null, sucursalIds: [] })
    renderConUsuario(<PaginaAccesoSucursales />)

    fireEvent.click(await screen.findByRole('button', { name: 'Editar acceso de Carlos Ibarra' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Clínica Central' }))
    expect(screen.getByRole('note')).toHaveTextContent('no podrá iniciar sesión')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar acceso' }))

    await waitFor(() => expect(guardarAsignacion).toHaveBeenCalledWith(3, { sucursalIds: [], principalId: null }))
    await screen.findByText('Acceso de Carlos Ibarra actualizado.')
    expect(within(fila('Carlos Ibarra')).getByText('Sin acceso · no puede iniciar sesión')).toBeInTheDocument()
  })

  it('impide que el administrador se quite la sucursal de su sesión activa', async () => {
    renderConUsuario(<PaginaAccesoSucursales />)
    fireEvent.click(await screen.findByRole('button', { name: 'Editar acceso de Laura Méndez' }))

    expect(screen.getByRole('checkbox', { name: /Clínica Central/ })).toBeDisabled()
    expect(screen.getByText('(tu sesión activa)')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Clínica Norte' })).toBeEnabled()
  })

  it('muestra el error del servidor y conserva la edición', async () => {
    vi.mocked(guardarAsignacion).mockRejectedValue(new Error('falló'))
    renderConUsuario(<PaginaAccesoSucursales />)

    fireEvent.click(await screen.findByRole('button', { name: 'Editar acceso de Carlos Ibarra' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Clínica Sur' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar acceso' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo completar la operación.')
    expect(screen.getByRole('checkbox', { name: 'Clínica Sur' })).toBeChecked()
  })

  it('filtra por sucursal y por empleados sin acceso', async () => {
    renderConUsuario(<PaginaAccesoSucursales />)
    await screen.findByRole('heading', { name: 'Acceso por sucursal' })

    fireEvent.change(screen.getByLabelText('Filtrar por sucursal'), { target: { value: '20' } })
    expect(screen.getByText(/Mostrando 1 de 3 empleados/)).toBeInTheDocument()
    expect(fila('Laura Méndez')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Filtrar por sucursal'), { target: { value: 'sin-acceso' } })
    expect(fila('Daniela Soto')).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Carlos Ibarra/ })).not.toBeInTheDocument()
  })
})
