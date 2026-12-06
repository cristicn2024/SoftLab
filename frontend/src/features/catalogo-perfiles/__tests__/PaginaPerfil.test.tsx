import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PaginaPerfil from '../PaginaPerfil'
import { crearPerfil, guardarPerfil, obtenerCatalogo } from '../servicio'

vi.mock('../servicio', () => ({ obtenerCatalogo: vi.fn(), crearPerfil: vi.fn(), guardarPerfil: vi.fn() }))

const COL = { id: 1, code: 'COL', name: 'Colesterol total', price: '120.00', status: true }
const TRI = { id: 2, code: 'TRI', name: 'Triglicéridos', price: '130.00', status: true }
const HDL = { id: 3, code: 'HDL', name: 'Colesterol HDL', price: '100.00', status: false }
const PERFIL = { id: 9, code: 'LIP', name: 'Perfil lipídico', price: '200.00', status: true, tests: [{ testId: 1, test: COL }, { testId: 2, test: TRI }] }

function abrir(ruta: string) {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/catalogo/perfiles/nuevo" element={<PaginaPerfil />} />
        <Route path="/catalogo/perfiles/:idPerfil/editar" element={<PaginaPerfil />} />
        <Route path="/catalogo/perfiles" element={<p>Lista de perfiles</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function siguiente() {
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
}

describe('Perfiles paso a paso', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(obtenerCatalogo).mockResolvedValue({ studies: [COL, TRI, HDL], profiles: [PERFIL] })
    vi.mocked(crearPerfil).mockResolvedValue({ ...PERFIL, id: 15, code: 'QS', name: 'Química sanguínea' })
    vi.mocked(guardarPerfil).mockResolvedValue()
  })

  it('crea un perfil en cuatro pasos y valida cada uno', async () => {
    abrir('/catalogo/perfiles/nuevo')
    expect(await screen.findByRole('heading', { name: 'Nuevo perfil' })).toBeInTheDocument()
    expect(screen.getByText('Paso 1 de 4 · Datos')).toBeInTheDocument()
    expect(screen.getByLabelText('Clave única *')).toHaveAttribute('placeholder', 'Ej. PQ-LIP')

    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Completa la clave y el nombre del perfil.')
    fireEvent.change(screen.getByLabelText('Clave única *'), { target: { value: 'QS' } })
    fireEvent.change(screen.getByLabelText('Nombre del perfil *'), { target: { value: 'Química sanguínea' } })
    siguiente()

    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona al menos un estudio para el perfil.')
    fireEvent.change(screen.getByLabelText('Buscar estudio por clave o nombre'), { target: { value: 'trigli' } })
    expect(screen.queryByText('Colesterol total')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /Triglicéridos/ }))
    fireEvent.change(screen.getByLabelText('Buscar estudio por clave o nombre'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Colesterol total/ }))
    expect(screen.getByText('2 estudios seleccionados')).toBeInTheDocument()
    expect(screen.getByText('Suma por separado: $250.00')).toBeInTheDocument()
    siguiente()

    fireEvent.change(screen.getByLabelText('Precio del perfil *'), { target: { value: '$200' } })
    expect(screen.getByText('El paciente ahorra $50.00 (20%) frente a los estudios por separado.')).toBeInTheDocument()
    siguiente()

    expect(screen.getByRole('heading', { name: 'Confirmación' })).toBeInTheDocument()
    expect(screen.getByText('TRI · Triglicéridos')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Crear perfil' }))
    expect(await screen.findByRole('heading', { name: 'Perfil creado' })).toBeInTheDocument()
    expect(crearPerfil).toHaveBeenCalledWith({ code: 'QS', name: 'Química sanguínea', price: '200', status: true, testIds: [2, 1] })
    expect(screen.getByRole('link', { name: 'Editar este perfil' })).toHaveAttribute('href', '/catalogo/perfiles/15/editar')
  })

  it('usa la suma de los estudios como precio y avisa de estudios inactivos', async () => {
    abrir('/catalogo/perfiles/nuevo')
    fireEvent.change(await screen.findByLabelText('Clave única *'), { target: { value: 'C' } })
    fireEvent.change(screen.getByLabelText('Nombre del perfil *'), { target: { value: 'Colesteroles' } })
    siguiente()
    fireEvent.click(screen.getByRole('checkbox', { name: /Colesterol HDL/ }))
    expect(screen.getByText('Este perfil incluye estudios inactivos: Colesterol HDL.')).toBeInTheDocument()
    siguiente()
    fireEvent.click(screen.getByRole('button', { name: 'Usar la suma ($100.00)' }))
    expect(screen.getByLabelText('Precio del perfil *')).toHaveValue('100.00')
  })

  it('edita un perfil existente y guarda con Ctrl + S', async () => {
    abrir('/catalogo/perfiles/9/editar')
    expect(await screen.findByText('Catálogo clínico / Perfiles / LIP / Editar')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre del perfil *')).toHaveValue('Perfil lipídico')
    fireEvent.click(screen.getByRole('button', { name: /^Paso 2: Estudios/ }))
    expect(screen.getByRole('checkbox', { name: /Colesterol total/ })).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: /Triglicéridos/ }))
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    expect(await screen.findByText('Cambios guardados. Quedaron registrados en la bitácora.')).toBeInTheDocument()
    expect(guardarPerfil).toHaveBeenCalledWith(9, { code: 'LIP', name: 'Perfil lipídico', price: '200.00', status: true, testIds: [1] })
  })

  it('pregunta antes de salir con cambios y regresa a la lista con Esc', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    abrir('/catalogo/perfiles/9/editar')
    fireEvent.change(await screen.findByLabelText('Nombre del perfil *'), { target: { value: 'Otro' } })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(confirmar).toHaveBeenCalled()
    expect(screen.queryByText('Lista de perfiles')).not.toBeInTheDocument()
    confirmar.mockReturnValue(true)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(await screen.findByText('Lista de perfiles')).toBeInTheDocument()
    confirmar.mockRestore()
  })

  it('muestra el error del servidor', async () => {
    vi.mocked(guardarPerfil).mockRejectedValue(new Error('x'))
    abrir('/catalogo/perfiles/9/editar')
    await screen.findByLabelText('Clave única *')
    fireEvent.click(screen.getByRole('button', { name: /^Paso 4: Confirmación/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
