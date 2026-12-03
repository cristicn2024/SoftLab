import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PaginaBitacora from '../PaginaBitacora'
import { exportarBitacoraPdf } from '../exportarPdf'
import { obtenerBitacora, obtenerTodaLaBitacora, verificarIntegridad } from '../servicio'
import type { Integridad, PaginaBitacora as Pagina } from '../tipos'

vi.mock('../servicio', () => ({ obtenerBitacora: vi.fn(), obtenerTodaLaBitacora: vi.fn(), verificarIntegridad: vi.fn() }))
vi.mock('../exportarPdf', () => ({ exportarBitacoraPdf: vi.fn() }))

const PAGINA: Pagina = {
  total: 2,
  pagina: 1,
  paginas: 1,
  usuarios: ['Andrea Ruiz', 'Laura Méndez'],
  sucursales: ['Clínica Central', 'Clínica Norte'],
  registros: [
    {
      id: 2,
      secuencia: 2,
      fecha: new Date(2026, 9, 20, 10, 16, 41, 250).toISOString(),
      usuarioId: 4,
      usuario: 'Andrea Ruiz',
      cuenta: 'andrea.ruiz',
      rol: 'chemist',
      sucursal: 'Clínica Norte',
      modulo: 'resultados',
      accion: 'Modificó resultado',
      entidad: 'resultado',
      entidadId: 501,
      ordenId: 57,
      folio: 'SL-261020-0057',
      resumen: 'Lípidos · Triglicéridos: 283 → 238 · Motivo: Error de tecleo',
      antes: { parametro: 'Triglicéridos', valor: '283', bandera: 'H' },
      despues: { parametro: 'Triglicéridos', valor: '238', bandera: 'H' },
      cambios: [{ campo: 'valor', antes: '283', despues: '238' }],
      hash: 'f'.repeat(64),
    },
    {
      id: 1,
      secuencia: 1,
      fecha: new Date(2026, 9, 20, 9, 41, 22, 0).toISOString(),
      usuarioId: 1,
      usuario: 'Laura Méndez',
      cuenta: 'laura.mendez',
      rol: 'admin',
      sucursal: 'Clínica Central',
      modulo: 'cobro',
      accion: 'Registró cobro',
      entidad: 'orden',
      entidadId: 57,
      ordenId: 57,
      folio: 'SL-261020-0057',
      resumen: 'Registró pago',
      antes: { pagado: '0.00', pagosRegistrados: [] },
      despues: {
        pagado: '840.00',
        pagosRegistrados: [
          { metodo: 'cash', monto: '500.00', referencia: null },
          { metodo: 'card', monto: '340.00', referencia: null },
        ],
      },
      cambios: [{ campo: 'pagado', antes: '0.00', despues: '840.00' }],
      hash: 'e'.repeat(64),
    },
  ],
}

const INTEGRA: Integridad = {
  integra: true,
  totalRegistros: 2,
  protegidaEnBaseDeDatos: true,
  ultimoHash: 'f'.repeat(64),
  problema: null,
  verificadaEn: '2026-11-25T18:00:00.000Z',
}

function abrir(ruta = '/administracion/bitacora') {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/administracion/bitacora" element={<PaginaBitacora />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('HU 7.4 · Bitácora de auditoría', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(obtenerBitacora).mockResolvedValue(PAGINA)
    vi.mocked(obtenerTodaLaBitacora).mockResolvedValue(PAGINA.registros)
    vi.mocked(verificarIntegridad).mockResolvedValue(INTEGRA)
    vi.mocked(exportarBitacoraPdf).mockResolvedValue()
  })

  it('muestra fecha y hora, usuario, sucursal, acción y detalle como el prototipo', async () => {
    abrir()
    const fila = (await screen.findByText('Modificó resultado')).closest('tr')!
    expect(within(fila).getByText('20 oct 2026 10:16:41')).toBeInTheDocument()
    expect(within(fila).getByText('andrea.ruiz')).toBeInTheDocument()
    expect(within(fila).getByText('Clínica Norte')).toBeInTheDocument()
    expect(within(fila).getByText('SL-261020-0057 · Triglicéridos 283 → 238 · Error de tecleo')).toBeInTheDocument()
    expect(screen.getByText('SL-261020-0057 · $840.00 · efectivo y tarjeta')).toBeInTheDocument()
    expect(screen.getByText('2 registros · el historial de cuentas desactivadas se conserva intacto.')).toBeInTheDocument()
  })

  it('no ofrece ninguna forma de borrar o editar registros', async () => {
    abrir()
    await screen.findByText('Modificó resultado')
    expect(screen.queryByRole('button', { name: /borrar|eliminar|editar/i })).not.toBeInTheDocument()
  })

  it('no muestra aviso cuando la bitácora está íntegra', async () => {
    abrir()
    await screen.findByText('Modificó resultado')
    await waitFor(() => expect(verificarIntegridad).toHaveBeenCalled())
    expect(screen.queryByRole('status', { name: 'Integridad de la bitácora' })).not.toBeInTheDocument()
  })

  it('alerta cuando la cadena fue alterada', async () => {
    vi.mocked(verificarIntegridad).mockResolvedValue({
      ...INTEGRA,
      integra: false,
      problema: { secuencia: 1, motivo: 'El registro 1 fue alterado después de guardarse.' },
    })
    abrir()
    expect(await screen.findByText('ALTERADA')).toBeInTheDocument()
    expect(screen.getByText(/El registro 1 fue alterado/)).toBeInTheDocument()
  })

  it('abre con el periodo de hoy y filtra por usuario, sucursal, tipo de acción y periodo', async () => {
    abrir()
    await screen.findByText('Modificó resultado')
    expect(obtenerBitacora).toHaveBeenCalledWith(expect.objectContaining({ periodo: 'hoy' }))
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'Andrea Ruiz' } })
    await waitFor(() => expect(obtenerBitacora).toHaveBeenLastCalledWith(expect.objectContaining({ usuario: 'Andrea Ruiz', pagina: 1 })))
    fireEvent.change(screen.getByLabelText('Sucursal'), { target: { value: 'Clínica Norte' } })
    await waitFor(() => expect(obtenerBitacora).toHaveBeenLastCalledWith(expect.objectContaining({ sucursal: 'Clínica Norte' })))
    fireEvent.change(screen.getByLabelText('Tipo de acción'), { target: { value: 'resultados' } })
    await waitFor(() => expect(obtenerBitacora).toHaveBeenLastCalledWith(expect.objectContaining({ modulo: 'resultados' })))
    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'mes' } })
    await waitFor(() => expect(obtenerBitacora).toHaveBeenLastCalledWith(expect.objectContaining({ periodo: 'mes' })))
  })

  it('abre filtrada por la orden que viene en la URL, con todo su historial', async () => {
    abrir('/administracion/bitacora?orden=11')
    await screen.findByText('Orden 11')
    expect(obtenerBitacora).toHaveBeenCalledWith(expect.objectContaining({ orden: '11', periodo: 'todo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro de orden' }))
    await waitFor(() => expect(obtenerBitacora).toHaveBeenLastCalledWith(expect.objectContaining({ orden: '' })))
  })

  it('exporta a PDF todos los registros con los filtros aplicados', async () => {
    abrir()
    await screen.findByText('Modificó resultado')
    fireEvent.change(screen.getByLabelText('Sucursal'), { target: { value: 'Clínica Norte' } })
    fireEvent.click(screen.getByRole('button', { name: 'Exportar' }))
    await waitFor(() => expect(exportarBitacoraPdf).toHaveBeenCalledWith(PAGINA.registros, expect.objectContaining({ sucursal: 'Clínica Norte' })))
    expect(obtenerTodaLaBitacora).toHaveBeenCalledWith(expect.objectContaining({ sucursal: 'Clínica Norte', periodo: 'hoy' }))
  })

  it('avisa si no se pudo exportar', async () => {
    vi.mocked(exportarBitacoraPdf).mockRejectedValue(new Error('sin espacio'))
    abrir()
    await screen.findByText('Modificó resultado')
    fireEvent.click(screen.getByRole('button', { name: 'Exportar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudo exportar/)
  })

  it('muestra el error si el usuario no es administrador', async () => {
    vi.mocked(obtenerBitacora).mockRejectedValue(new Error('403'))
    vi.mocked(verificarIntegridad).mockRejectedValue(new Error('403'))
    abrir()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
