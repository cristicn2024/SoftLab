import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReferenciasPage from '../ReferenciasPage';
import { api } from '../../services/api';

vi.mock('../../services/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

const VERSION = {
  id: 3,
  parameterId: 7,
  effectiveFrom: '2026-11-01T08:00:00.000Z',
  userName: 'Laura Méndez',
  rules: [
    {
      type: 'numeric', gender: null, ageUnit: 'years', minAge: 0, maxAge: null, condition: '', minWeeks: null, maxWeeks: null,
      low: 70, high: 99, criticalLow: null, criticalHigh: null, expected: null, display: '70 – 99 mg/dL', unit: 'mg/dL', method: 'Glucosa oxidasa',
    },
  ],
};
const data = {
  studies: [
    { id: 1, name: 'Glucosa', parameters: [{ id: 7, name: 'Glucosa en suero' }, { id: 8, name: 'Glucosa capilar' }] },
    { id: 2, name: 'Biometría hemática', parameters: [] },
  ],
  versions: [VERSION],
  audits: [],
};

function siguiente() {
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
}

async function elegirParametro(id = '8') {
  render(<ReferenciasPage />);
  fireEvent.change(await screen.findByLabelText('Estudio'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Parámetro', { selector: 'select' }), { target: { value: id } });
}

describe('HU 1.2 · rangos de referencia paso a paso', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data });
  });

  it('muestra un paso a la vez y pide el parámetro antes de avanzar', async () => {
    render(<ReferenciasPage />);
    expect(await screen.findByText('Paso 1 de 5 · Parámetro')).toBeInTheDocument();
    expect(screen.getByLabelText('Parámetro', { selector: 'select' })).toBeDisabled();
    siguiente();
    expect(screen.getByRole('alert')).toHaveTextContent('Elige el estudio y el parámetro.');
    expect(screen.getByRole('button', { name: /^Paso 3: Valores/ })).toBeDisabled();
  });

  it('parte de la versión vigente del parámetro', async () => {
    await elegirParametro('7');
    expect(screen.getByText(/Versión vigente desde .* 1 rango · Laura Méndez/)).toBeInTheDocument();
    siguiente();
    expect(screen.getByText('Paso 2 de 5 · Población')).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: /^Rango \d/ })).toHaveLength(1);
    siguiente();
    expect(screen.getByLabelText('Mínimo')).toHaveValue(70);
    expect(screen.getByLabelText('Reactivo / método')).toHaveValue('Glucosa oxidasa');
  });

  it('agrega un rango que continúa donde termina el anterior y valida huecos de edad', async () => {
    await elegirParametro();
    siguiente();
    fireEvent.change(screen.getByLabelText('Edad final'), { target: { value: '18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar rango' }));
    expect(screen.getAllByRole('group', { name: /^Rango \d/ })).toHaveLength(2);
    expect(screen.getByLabelText('Edad inicial', { selector: '#rf-edad-min-1' })).toHaveValue(18);

    fireEvent.change(screen.getByLabelText('Edad inicial', { selector: '#rf-edad-min-1' }), { target: { value: '20' } });
    siguiente();
    expect(screen.getByRole('alert')).toHaveTextContent('hay huecos o traslapes de edad');

    fireEvent.click(screen.getByRole('button', { name: 'Quitar rango 2' }));
    fireEvent.change(screen.getByLabelText('Edad final'), { target: { value: '' } });
    siguiente();
    expect(screen.getByText('Paso 3 de 5 · Valores')).toBeInTheDocument();
  });

  it('las semanas solo aparecen con una condición y el error se marca dentro del rango', async () => {
    await elegirParametro();
    siguiente();
    expect(screen.queryByLabelText('Semana inicial')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Condición especial'), { target: { value: 'jjj' } });
    fireEvent.change(screen.getByLabelText('Semana inicial'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Semana final'), { target: { value: '0' } });
    siguiente();
    const aviso = screen.getByRole('alert');
    expect(aviso).toHaveTextContent('La semana final debe ser mayor que la inicial (por ejemplo, 0 a 14). Si la condición no se mide en semanas, deja ambas vacías.');
    expect(aviso.closest('fieldset')).toHaveClass('rf-rango-error');

    fireEvent.change(screen.getByLabelText('Semana inicial'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Semana final'), { target: { value: '' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('captura un rango numérico con la referencia sugerida y lo guarda', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { id: 9 } });
    await elegirParametro();
    siguiente();
    siguiente();

    siguiente();
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe la unidad de medida.');
    fireEvent.change(screen.getByLabelText('Unidad de medida'), { target: { value: 'mg/dL' } });
    fireEvent.change(screen.getByLabelText('Mínimo'), { target: { value: '60' } });
    fireEvent.change(screen.getByLabelText('Máximo'), { target: { value: '110' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usar «60 – 110 mg/dL» como referencia visible' }));
    expect(screen.getByLabelText('Referencia visible')).toHaveValue('60 – 110 mg/dL');
    fireEvent.change(screen.getByLabelText('Reactivo / método'), { target: { value: 'Glucómetro' } });
    siguiente();
    siguiente();

    expect(screen.getByRole('heading', { name: 'Confirmación' })).toBeInTheDocument();
    expect(screen.getByText('Glucosa capilar')).toBeInTheDocument();
    expect(screen.getByText('Todos · Todas las edades')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nueva versión' }));

    expect(await screen.findByRole('heading', { name: 'Versión guardada en bitácora.' })).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith(
      '/referencias/8',
      expect.objectContaining({
        rules: [expect.objectContaining({ type: 'numeric', low: 60, high: 110, unit: 'mg/dL', display: '60 – 110 mg/dL', method: 'Glucómetro', expected: null })],
      }),
    );
  });

  it('envía una referencia de texto abierto sin límites numéricos', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { id: 1 } });
    await elegirParametro();
    siguiente();
    siguiente();
    fireEvent.change(screen.getByLabelText('Tipo de resultado'), { target: { value: 'text' } });
    expect(screen.queryByLabelText('Mínimo')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Reactivo / método'), { target: { value: 'Método QA' } });
    fireEvent.change(screen.getByLabelText('Referencia visible'), { target: { value: 'Descripción libre' } });
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    await screen.findByRole('heading', { name: 'Versión guardada en bitácora.' });
    expect(api.post).toHaveBeenCalledWith('/referencias/8', expect.objectContaining({ rules: [expect.objectContaining({ type: 'text', method: 'Método QA', low: null })] }));
  });

  it('crea un parámetro nuevo y lo deja elegido', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { id: 12 } });
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data })
      .mockResolvedValueOnce({ data: { ...data, studies: [{ id: 2, name: 'Biometría hemática', parameters: [{ id: 12, name: 'Hemoglobina' }] }] } });
    render(<ReferenciasPage />);
    fireEvent.change(await screen.findByLabelText('Estudio'), { target: { value: '2' } });
    expect(screen.getByText(/aún no tiene parámetros/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Crear parámetro nuevo en Biometría hemática' }));
    fireEvent.change(screen.getByLabelText('Nombre del parámetro nuevo'), { target: { value: 'Hemoglobina' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear parámetro' }));
    expect(await screen.findByText('Parámetro creado. Configura su primera versión.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/referencias/parametros/crear', { testId: 2, name: 'Hemoglobina' });
    expect(screen.getByLabelText('Parámetro', { selector: 'select' })).toHaveValue('12');
  });

  it('muestra el error del servidor al rechazar la versión', async () => {
    vi.mocked(api.post).mockRejectedValue({ response: { data: { error: { mensaje: 'Hay huecos de edad' } } } });
    await elegirParametro('7');
    for (let i = 0; i < 4; i++) siguiente();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nueva versión' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Hay huecos de edad'));
  });
});
