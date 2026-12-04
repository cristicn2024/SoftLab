import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../compartido/api'
import PaginaVentas from '../PaginaVentas'

vi.mock('../../../compartido/api', async (original) => {
  const real = await original<typeof import('../../../compartido/api')>()
  return { ...real, api: { get: vi.fn() } }
})

const get = vi.mocked(api.get)

const REPORTE = {
  laboratorio: 'Laboratorio Santa Lucía',
  generadoEn: '2026-11-30T19:00:00.000Z',
  filtros: { branchId: null, sucursal: 'Todas las sucursales', from: '2026-01-01', to: '2026-11-30', method: null, metodo: 'Todos', granularity: 'monthly' },
  resumen: { ingresos: 412380, ordenes: 1284, ticketPromedio: 321.17, saldoPorCobrar: 6940, ordenesConSaldo: 18, ingresosAnioAnterior: 380000, variacion: 8.5 },
  serie: [
    { clave: '2026-01-01', etiqueta: 'Ene', ingresos: 34200 },
    { clave: '2026-02-01', etiqueta: 'Feb', ingresos: 36800 },
  ],
  metodos: [
    { method: 'cash', etiqueta: 'Efectivo', ordenes: 612, ingresos: 168240, porcentaje: 40.8 },
    { method: 'card', etiqueta: 'Tarjeta', ordenes: 538, ingresos: 197940, porcentaje: 48 },
    { method: 'transfer', etiqueta: 'Transferencia', ordenes: 134, ingresos: 46200, porcentaje: 11.2 },
  ],
  total: { ordenes: 1284, ingresos: 412380, porcentaje: 100 },
  sucursales: [
    { id: 1, name: 'Clínica Central' },
    { id: 2, name: 'Clínica Norte' },
  ],
}

function abrir() {
  return render(
    <MemoryRouter>
      <PaginaVentas />
    </MemoryRouter>,
  )
}

describe('HU 9.1 · Reportes financieros y de ventas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    get.mockResolvedValue({ data: REPORTE })
  })

  it('CA 1: muestra indicadores y la gráfica del periodo', async () => {
    abrir()
    expect(await screen.findByText('$412,380')).toBeInTheDocument()
    expect(screen.getByText('+8.5% vs. mismo periodo 2025')).toBeInTheDocument()
    expect(screen.getByText('18 órdenes pendientes')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Ingresos mensuales · todas las sucursales/ })).toBeInTheDocument()
  })

  it('CA 1: cambiar a la vista diaria pide la serie por día del mes', async () => {
    abrir()
    await screen.findByText('$412,380')
    fireEvent.click(screen.getByRole('tab', { name: 'Diario' }))
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('/reports/finance', expect.objectContaining({ params: expect.objectContaining({ granularity: 'daily' }) })))
    const ultima = get.mock.calls.at(-1)?.[1] as { params: { from: string } }
    expect(ultima.params.from.endsWith('-01')).toBe(true)
  })

  it('CA 2: desglosa por método y aplica los filtros de sucursal y método', async () => {
    abrir()
    expect(await screen.findByText('$197,940.00')).toBeInTheDocument()
    expect(screen.getByText('11.2%')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Sucursal'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Método de pago'), { target: { value: 'card' } })
    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith(
        '/reports/finance',
        expect.objectContaining({ params: expect.objectContaining({ branchId: 2, method: 'card' }) }),
      ),
    )
  })

  it('CA 2: exporta a Excel con los mismos filtros', async () => {
    const crear = vi.fn(() => 'blob:ventas')
    Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() })
    abrir()
    await screen.findByText('$412,380')
    get.mockResolvedValueOnce({ data: new Blob(['PK']) })

    fireEvent.click(screen.getByRole('button', { name: 'Exportar a Excel' }))
    await waitFor(() =>
      expect(get).toHaveBeenCalledWith(
        '/reports/finance/export',
        expect.objectContaining({ params: expect.objectContaining({ format: 'xlsx', granularity: 'monthly' }), responseType: 'blob' }),
      ),
    )
    expect(crear).toHaveBeenCalled()
  })

  it('CP-9.1-N: un rango invertido no se consulta, oculta los datos anteriores y no deja exportar', async () => {
    abrir()
    await screen.findByText('$412,380')
    const llamadas = get.mock.calls.length

    fireEvent.change(screen.getByLabelText('Rango'), { target: { value: 'personalizado' } })
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-06-30' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-06-01' } })

    expect(await screen.findByText(/La fecha inicial no puede ser posterior a la final/)).toBeInTheDocument()
    expect(screen.queryByText('$412,380')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exportar a Excel' })).toBeDisabled()
    const pedidas = get.mock.calls.slice(llamadas).map((llamada) => (llamada[1] as { params: { from: string; to: string } }).params)
    expect(pedidas.some((params) => params.from > params.to)).toBe(false)
  })

  it('CP-9.1-N: un periodo sin cobros muestra un estado vacío en lugar de -100%', async () => {
    get.mockResolvedValue({
      data: {
        ...REPORTE,
        resumen: { ingresos: 0, ordenes: 0, ticketPromedio: 0, saldoPorCobrar: 0, ordenesConSaldo: 0, ingresosAnioAnterior: 5000, variacion: -100 },
        serie: [{ clave: '2027-03-01', etiqueta: 'Mar', ingresos: 0 }],
        metodos: REPORTE.metodos.map((fila) => ({ ...fila, ordenes: 0, ingresos: 0, porcentaje: 0 })),
        total: { ordenes: 0, ingresos: 0, porcentaje: 0 },
      },
    })
    abrir()
    expect(await screen.findByText('No hay cobros registrados en este periodo con los filtros elegidos.')).toBeInTheDocument()
    expect(screen.getByText('Sin movimientos en este periodo')).toBeInTheDocument()
    expect(screen.queryByText(/-100/)).not.toBeInTheDocument()
  })
})
