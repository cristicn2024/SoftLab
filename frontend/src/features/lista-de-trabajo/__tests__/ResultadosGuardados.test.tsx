import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ResultadosGuardados } from '../ResultadosGuardados'
import { modificarResultado } from '../servicio'
import type { ResultadoGuardado } from '../tipos'

vi.mock('../servicio', () => ({ modificarResultado: vi.fn() }))

const GLUCOSA: ResultadoGuardado = {
  resultId: 501,
  orderItemId: 1,
  parameterId: 7,
  testName: 'Química sanguínea',
  parameterName: 'Glucosa',
  unit: 'mg/dL',
  value: '95',
  flag: 'Normal',
  rangeText: '70 – 99',
  rule: { low: 70, high: 99, criticalLow: 40, criticalHigh: 500 },
  capturedAt: '2026-11-25T16:00:00.000Z',
}

function abrir(onModificado = vi.fn()) {
  render(<ResultadosGuardados idOrden={10} resultados={[GLUCOSA]} onModificado={onModificado} />)
  return onModificado
}

describe('HU 7.4 CA3 · Corregir un resultado guardado', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(modificarResultado).mockResolvedValue({ resultId: 501, value: '130', flag: 'H' })
  })

  it('lista los resultados guardados', () => {
    abrir()
    expect(screen.getByText('Glucosa')).toBeInTheDocument()
    expect(screen.getByText('95')).toBeInTheDocument()
    expect(screen.getByText('70 – 99')).toBeInTheDocument()
  })

  it('guarda el nuevo valor sin pedir nada más y avisa que quedó en la bitácora', async () => {
    const onModificado = abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Modificar' }))
    fireEvent.change(screen.getByLabelText('Nuevo valor de Glucosa'), { target: { value: '130' } })
    expect(screen.getByText('H')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))

    await waitFor(() => expect(modificarResultado).toHaveBeenCalledWith(10, 501, { value: '130' }))
    expect(onModificado).toHaveBeenCalledWith('Glucosa modificado. El cambio quedó registrado en la bitácora.')
  })

  it('manda el motivo cuando se escribe', async () => {
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Modificar' }))
    fireEvent.change(screen.getByLabelText('Nuevo valor de Glucosa'), { target: { value: '98' } })
    fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: ' Error de transcripción ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
    await waitFor(() => expect(modificarResultado).toHaveBeenCalledWith(10, 501, { value: '98', reason: 'Error de transcripción' }))
  })

  it('no manda nada si el valor no cambió o no es válido', async () => {
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Modificar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
    expect(await screen.findByText('El valor es igual al guardado.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Nuevo valor de Glucosa'), { target: { value: 'alto' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
    expect(await screen.findByText('Este estudio lleva un valor numérico.')).toBeInTheDocument()
    expect(modificarResultado).not.toHaveBeenCalled()
  })

  it('un valor crítico pide a quién se notificó', async () => {
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Modificar' }))
    fireEvent.change(screen.getByLabelText('Nuevo valor de Glucosa'), { target: { value: '600' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
    expect(await screen.findByText('Es un valor crítico: escribe a quién se notificó.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Nombre de quien se notificó'), { target: { value: 'Dra. Pérez' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
    await waitFor(() =>
      expect(modificarResultado).toHaveBeenCalledWith(10, 501, {
        value: '600',
        notification: { recipient: 'doctor', recipientName: 'Dra. Pérez', contactMethod: 'phone' },
      }),
    )
  })

  it('muestra el error del servidor y conserva la edición', async () => {
    vi.mocked(modificarResultado).mockRejectedValue(new Error('conflicto'))
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Modificar' }))
    fireEvent.change(screen.getByLabelText('Nuevo valor de Glucosa'), { target: { value: '120' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByLabelText('Nuevo valor de Glucosa')).toHaveValue('120')
  })
})
