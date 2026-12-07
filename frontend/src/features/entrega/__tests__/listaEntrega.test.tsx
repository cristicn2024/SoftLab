import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../services/api'
import { renderConUsuario } from '../../../test/usuario'
import PaginaEntrega from '../PaginaEntrega'

vi.mock('../../../services/api')

const ORDENES = [
  { id: 8, folio: 'SL-0008', createdAt: '2026-12-05T16:00:00Z', patientName: 'María López', totalItems: 2, validatedItems: 2, balance: '0.00', deliveredAt: null, state: 'lista' },
  { id: 9, folio: 'SL-0009', createdAt: '2026-12-05T17:00:00Z', patientName: 'Juan Pérez', totalItems: 3, validatedItems: 1, balance: '150.00', deliveredAt: null, state: 'en_proceso' },
]

function abrir() {
  renderConUsuario(
    <MemoryRouter initialEntries={['/resultados/entrega']}>
      <PaginaEntrega />
    </MemoryRouter>,
  )
}

describe('Entrega de resultados · lista de órdenes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({ data: ORDENES } as never)
  })

  it('muestra las órdenes de la sucursal con su avance, pago y estado', async () => {
    abrir()
    const tabla = await screen.findByRole('table', { name: 'Órdenes para entrega de resultados' })
    expect(api.get).toHaveBeenCalledWith('/reports/orders', { params: { q: '', estado: 'pendientes' } })
    expect(screen.getByText(/Órdenes de Clínica Central/)).toBeInTheDocument()

    const filas = within(tabla).getAllByRole('row')
    expect(filas[1]).toHaveTextContent('SL-0008')
    expect(filas[1]).toHaveTextContent('María López')
    expect(filas[1]).toHaveTextContent('Listos (2/2)')
    expect(filas[1]).toHaveTextContent('Pagada')
    expect(filas[1]).toHaveTextContent('Pendiente')
    expect(filas[2]).toHaveTextContent('1 de 3 completos')
    expect(filas[2]).toHaveTextContent('Saldo $150.00')
    expect(filas[2]).toHaveTextContent('Saldo $150.00')
    expect(screen.getByRole('button', { name: 'Por entregar' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('abre la entrega de la orden elegida sin capturar su número', async () => {
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Entregar SL-0008' }))
    expect(await screen.findByRole('dialog', { name: 'Entrega de resultados' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Entrega de resultados · SL-0008 · María López' })).toBeInTheDocument()
  })

  it('filtra por estado y busca por folio o paciente', async () => {
    abrir()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Entregadas' }))
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/reports/orders', { params: { q: '', estado: 'entregadas' } }))
    expect(screen.getByRole('button', { name: 'Entregadas' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.change(screen.getByLabelText('Buscar orden por folio o paciente'), { target: { value: 'maría' } })
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/reports/orders', { params: { q: 'maría', estado: 'entregadas' } }))
  })

  it('ofrece volver a entregar una orden ya entregada', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: [{ ...ORDENES[0], deliveredAt: '2026-12-05T18:00:00Z', state: 'entregada' }],
    } as never)
    abrir()
    expect(await screen.findByRole('button', { name: 'Volver a entregar SL-0008' })).toBeInTheDocument()
    expect(screen.getByText(/^Entregada ·/)).toBeInTheDocument()
  })

  it('avisa cuando no hay órdenes pendientes', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [] } as never)
    abrir()
    expect(await screen.findByText('No hay órdenes pendientes de entregar en esta sucursal.')).toBeInTheDocument()
  })

  it('muestra el error si no se puede cargar la lista', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('sin red'))
    abrir()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
