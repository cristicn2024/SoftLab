import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PaginaEstudio from '../PaginaEstudio'
import { crearEstudio, guardarEstudio, obtenerEstudio, obtenerLaboratorios } from '../servicio'
import type { EstudioCatalogo } from '../tipos'

vi.mock('../servicio', () => ({ obtenerEstudio: vi.fn(), obtenerLaboratorios: vi.fn(), guardarEstudio: vi.fn(), crearEstudio: vi.fn() }))

const HBA: EstudioCatalogo = {
  id: 7,
  code: 'HBA001',
  name: 'Hemoglobina glucosilada (HbA1c)',
  price: '320.00',
  status: true,
  department: 'Química clínica',
  sampleType: 'Sangre',
  containerType: 'Tubo con EDTA',
  sampleVolume: '3.000',
  sampleVolumeUnit: 'ml',
  fastingHours: 0,
  preparationInstructions: 'Informar si hubo transfusión reciente',
  genderRestriction: 'BOTH',
  externalLabId: null,
  turnaroundDays: null,
  outsourcingCost: null,
}

function abrir(ruta = '/catalogo/estudios/7/editar') {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/catalogo/estudios/nuevo" element={<PaginaEstudio />} />
        <Route path="/catalogo/estudios/:idEstudio/editar" element={<PaginaEstudio />} />
        <Route path="/catalogo/estudios" element={<p>Lista de estudios</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function siguiente() {
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
}

function irAlPaso(numero: number, titulo: string) {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Paso ${numero}: ${titulo} `) }))
}

describe('HU 1.6 · Editar estudio paso a paso', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(obtenerEstudio).mockResolvedValue(HBA)
    vi.mocked(obtenerLaboratorios).mockResolvedValue([{ id: 2, name: 'Laboratorio Referencia Nacional' }])
    vi.mocked(guardarEstudio).mockResolvedValue()
  })

  it('muestra un paso a la vez con los datos del estudio', async () => {
    abrir()
    expect(await screen.findByRole('heading', { name: 'Editar estudio' })).toBeInTheDocument()
    expect(screen.getByText('Catálogo clínico / Estudios / HBA001 / Editar')).toBeInTheDocument()
    expect(screen.getByText('Paso 1 de 5 · Datos')).toBeInTheDocument()
    expect(screen.getByLabelText('Clave única *')).toHaveValue('HBA001')
    expect(screen.queryByLabelText('Volumen requerido')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()

    siguiente()
    expect(screen.getByText('Paso 2 de 5 · Muestra')).toBeInTheDocument()
    expect(screen.getByLabelText('Volumen requerido')).toHaveValue('3 ml')
    expect(screen.queryByLabelText('Clave única *')).not.toBeInTheDocument()

    siguiente()
    expect(screen.getByText('No requiere ayuno')).toBeInTheDocument()

    siguiente()
    expect(screen.getByRole('heading', { name: 'Laboratorio externo' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Se procesa en laboratorio externo' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByLabelText('Laboratorio que lo procesa')).toBeDisabled()
  })

  it('al regresar conserva lo capturado', async () => {
    abrir()
    const nombre = await screen.findByLabelText('Nombre del estudio *')
    fireEvent.change(nombre, { target: { value: 'HbA1c' } })
    siguiente()
    fireEvent.change(screen.getByLabelText('Volumen requerido'), { target: { value: '4 ml' } })
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(screen.getByLabelText('Nombre del estudio *')).toHaveValue('HbA1c')
    siguiente()
    expect(screen.getByLabelText('Volumen requerido')).toHaveValue('4 ml')
  })

  it('no avanza si falta la clave y no deja saltar a pasos posteriores', async () => {
    abrir()
    fireEvent.change(await screen.findByLabelText('Clave única *'), { target: { value: ' ' } })
    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Completa la clave, el nombre y el área del estudio.')
    expect(screen.getByText('Paso 1 de 5 · Datos')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Paso 3: Indicaciones/ })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Clave única *'), { target: { value: 'HBA002' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('valida el volumen en el paso de muestra', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    siguiente()
    fireEvent.change(screen.getByLabelText('Volumen requerido'), { target: { value: 'mucho' } })
    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el volumen con número y unidad, por ejemplo 3 ml.')
  })

  it('marca el estudio como externo, lo revisa en la confirmación y guarda', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(4, 'Laboratorio externo')
    fireEvent.click(screen.getByRole('switch', { name: 'Se procesa en laboratorio externo' }))
    expect(screen.getByText('Activo', { selector: 'span' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Laboratorio que lo procesa'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Tiempo estimado de entrega en días'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Costo de maquila, opcional'), { target: { value: '$90.00' } })
    siguiente()

    expect(screen.getByRole('heading', { name: 'Confirmación' })).toBeInTheDocument()
    expect(screen.getByText('Laboratorio Referencia Nacional')).toBeInTheDocument()
    expect(screen.getByText('3 días')).toBeInTheDocument()
    expect(screen.getByText('$320.00')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await screen.findByText('Cambios guardados. Quedaron registrados en la bitácora.')
    expect(guardarEstudio).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ isExternal: true, externalLabId: 2, turnaroundDays: 3, outsourcingCost: '90.00', price: '320.00' }),
    )
  })

  it('no avanza si falta el laboratorio y lo avisa', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(4, 'Laboratorio externo')
    fireEvent.click(screen.getByRole('switch', { name: 'Se procesa en laboratorio externo' }))
    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona el laboratorio que procesa el estudio.')
    expect(screen.getByRole('button', { name: /^Paso 5: Confirmación/ })).toBeDisabled()
    expect(guardarEstudio).not.toHaveBeenCalled()
  })

  it('desde la confirmación, Editar regresa al paso de ese bloque', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(5, 'Confirmación')
    fireEvent.click(screen.getByRole('button', { name: 'Editar muestra' }))
    expect(screen.getByText('Paso 2 de 5 · Muestra')).toBeInTheDocument()
  })

  it('guarda con Ctrl + S y regresa con Esc', async () => {
    abrir()
    await screen.findByRole('heading', { name: 'Editar estudio' })
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await waitFor(() => expect(guardarEstudio).toHaveBeenCalled())
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(await screen.findByText('Lista de estudios')).toBeInTheDocument()
  })

  it('Ctrl + S lleva al paso pendiente en vez de guardar', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(4, 'Laboratorio externo')
    fireEvent.click(screen.getByRole('switch', { name: 'Se procesa en laboratorio externo' }))
    irAlPaso(1, 'Datos')
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    expect(screen.getByText('Paso 4 de 5 · Laboratorio externo')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona el laboratorio que procesa el estudio.')
    expect(guardarEstudio).not.toHaveBeenCalled()
  })

  it('Ctrl + Enter avanza al siguiente paso', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(screen.getByText('Paso 2 de 5 · Muestra')).toBeInTheDocument()
  })

  it('pregunta antes de salir con cambios sin guardar', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    abrir()
    fireEvent.change(await screen.findByLabelText('Nombre del estudio *'), { target: { value: 'Otro nombre' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(confirmar).toHaveBeenCalled()
    expect(screen.queryByText('Lista de estudios')).not.toBeInTheDocument()
    confirmar.mockRestore()
  })

  it('agrega y quita indicaciones de preparación', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(3, 'Indicaciones')
    fireEvent.click(screen.getByRole('button', { name: 'Agregar indicación' }))
    fireEvent.change(screen.getByLabelText('Nueva indicación'), { target: { value: 'Acudir antes de las 9:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getByText('Acudir antes de las 9:00')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar No requiere ayuno' }))
    expect(screen.queryByText('No requiere ayuno')).not.toBeInTheDocument()
  })

  it('avisa si la indicación está vacía', async () => {
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(3, 'Indicaciones')
    fireEvent.click(screen.getByRole('button', { name: 'Agregar indicación' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe la indicación.')
  })

  it('muestra el error del servidor', async () => {
    vi.mocked(guardarEstudio).mockRejectedValue(new Error('x'))
    abrir()
    await screen.findByLabelText('Clave única *')
    irAlPaso(5, 'Confirmación')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('Crear estudio paso a paso', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(obtenerLaboratorios).mockResolvedValue([{ id: 2, name: 'Laboratorio Referencia Nacional' }])
    vi.mocked(crearEstudio).mockResolvedValue({ ...HBA, id: 31, code: 'GLU001', name: 'Glucosa en ayuno' })
  })

  it('captura el estudio en cinco pasos y lo crea', async () => {
    abrir('/catalogo/estudios/nuevo')
    expect(await screen.findByRole('heading', { name: 'Nuevo estudio' })).toBeInTheDocument()
    expect(obtenerEstudio).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Clave única *')).toHaveAttribute('placeholder', 'Ej. GLU001')
    expect(screen.getByLabelText('Nombre del estudio *')).toHaveAttribute('placeholder', 'Ej. Glucosa en ayuno')
    expect(screen.getByLabelText('Precio *')).toHaveAttribute('placeholder', 'Ej. $350.00')

    fireEvent.change(screen.getByLabelText('Clave única *'), { target: { value: 'glu001' } })
    fireEvent.change(screen.getByLabelText('Precio *'), { target: { value: '$150' } })
    fireEvent.change(screen.getByLabelText('Nombre del estudio *'), { target: { value: 'Glucosa en ayuno' } })
    fireEvent.change(screen.getByLabelText('Área / departamento *'), { target: { value: 'Química clínica' } })
    siguiente()

    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona el tipo de muestra.')
    fireEvent.change(screen.getByLabelText('Tipo de muestra *'), { target: { value: 'Suero' } })
    siguiente()

    fireEvent.click(screen.getByRole('button', { name: 'Agregar indicación' }))
    fireEvent.change(screen.getByLabelText('Tipo de indicación'), { target: { value: 'ayuno' } })
    fireEvent.change(screen.getByLabelText('Nueva indicación'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))
    siguiente()
    siguiente()

    expect(screen.getByText('GLU001')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()
    expect(screen.getByText('Ayuno de 8 horas')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Crear estudio' }))

    expect(await screen.findByText('Estudio creado', { selector: 'h2' })).toBeInTheDocument()
    expect(crearEstudio).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'glu001',
        name: 'Glucosa en ayuno',
        price: '150',
        department: 'Química clínica',
        sampleType: 'Suero',
        fastingHours: 8,
        status: true,
        isExternal: false,
      }),
    )
    expect(screen.getByRole('link', { name: 'Editar este estudio' })).toHaveAttribute('href', '/catalogo/estudios/31/editar')

    fireEvent.click(screen.getByRole('button', { name: 'Crear otro estudio' }))
    expect(screen.getByLabelText('Clave única *')).toHaveValue('')
  })

  it('pide un precio válido antes de avanzar', async () => {
    abrir('/catalogo/estudios/nuevo')
    fireEvent.change(await screen.findByLabelText('Clave única *'), { target: { value: 'GLU001' } })
    fireEvent.change(screen.getByLabelText('Nombre del estudio *'), { target: { value: 'Glucosa' } })
    fireEvent.change(screen.getByLabelText('Área / departamento *'), { target: { value: 'Química clínica' } })
    siguiente()
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el precio del estudio, por ejemplo $320.00.')
    expect(screen.getByText('Paso 1 de 5 · Datos')).toBeInTheDocument()
  })
})
