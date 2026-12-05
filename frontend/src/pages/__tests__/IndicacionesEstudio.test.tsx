import { screen, fireEvent, act, within } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

import { api } from '../../services/api';
import { capturarHastaIndicaciones, simularApi, vistaPrevia as preview } from '../../test/nuevaOrden';

vi.mock('../../services/api');

// La Nueva orden es un asistente: las indicaciones se revisan en su propio paso, después de Estudios.
async function capturarOrden(previewData = preview()) {
  simularApi({ preview: previewData });
  await capturarHastaIndicaciones();
}

async function confirmarOrden() {
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  await act(async () => { await Promise.resolve(); });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar y continuar al cobro' }));
  await act(async () => { await Promise.resolve(); });
}

const PANEL = { name: 'Indicaciones preanalíticas' };

describe('HU 5.2 · Indicaciones del Estudio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. muestra el panel con las indicaciones en el paso Indicaciones al agregar el estudio', async () => {
    await capturarOrden();
    const panel = await screen.findByRole('region', PANEL);

    expect(within(panel).getByText('Indicaciones de preparación')).toBeInTheDocument();
    expect(within(panel).getByText(/Ayuno/)).toBeInTheDocument();
    expect(within(panel).getByText(/8 horas/)).toBeInTheDocument();
  });

  it.skip('2. distingue visualmente en la lista de la orden los estudios con indicaciones', async () => {
    await capturarOrden();
    await screen.findByRole('region', PANEL);

    const fila = screen.getByRole('row', { name: /Glucosa en ayuno/ });
    expect(within(fila).getByText(/indicaciones/i)).toBeInTheDocument();
  });

  it('3. muestra consolidadas las indicaciones de estudios distintos de un perfil', async () => {
    await capturarOrden(preview({
      ayunos: [
        { horas: 8, texto: 'Ayuno 8 horas', estudios: ['Glucosa en ayuno'] },
        { horas: 12, texto: 'Ayuno 12 horas', estudios: ['Perfil lipídico'] },
      ],
      preparacion: [
        { texto: 'Acudir temprano', estudios: ['Glucosa en ayuno', 'Perfil lipídico'] },
      ],
    }));
    const panel = await screen.findByRole('region', PANEL);

    const consolidada = within(panel).getByText((_, element) =>
      element?.tagName.toLowerCase() === 'p' &&
      (element.textContent ?? '').includes('Acudir temprano') &&
      (element.textContent ?? '').includes('Glucosa en ayuno') &&
      (element.textContent ?? '').includes('Perfil lipídico')
    );
    expect(consolidada).toBeInTheDocument();
    expect(within(panel).getByText(/8 horas/)).toBeInTheDocument();
    expect(within(panel).getByText(/12 horas/)).toBeInTheDocument();
  });

  it('4. confirma con F2 que informó al paciente y registra la confirmación al cerrar', async () => {
    await capturarOrden(preview({ conflictos: ['El paciente no cumplió el ayuno'] }));
    const panel = await screen.findByRole('region', PANEL);
    const confirmacion = within(panel).getByRole('checkbox', { name: /Confirmo que revisé/i });

    fireEvent.keyDown(screen.getByRole('button', { name: 'Siguiente' }), { key: 'F2' });
    await act(async () => { await Promise.resolve(); });

    expect(confirmacion).toBeChecked();

    await confirmarOrden();

    const envio = (api.post as any).mock.calls.find(([url]: [string]) => url === '/orders');
    expect(envio?.[1]).toMatchObject({ reviewedInstructionConflicts: true });
  });

  it('5a. permite imprimir las indicaciones', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    await capturarOrden();
    const panel = await screen.findByRole('region', PANEL);

    fireEvent.click(within(panel).getByRole('button', { name: /Imprimir indicaciones/i }));

    expect(imprimir).toHaveBeenCalledTimes(1);
    imprimir.mockRestore();
  });

  it.skip('5b. permite enviar las indicaciones al paciente por correo o mensaje', async () => {
    await capturarOrden();
    const panel = await screen.findByRole('region', PANEL);

    expect(within(panel).getByRole('button', { name: /correo/i })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /mensaje|whatsapp/i })).toBeInTheDocument();
  });

  it.skip('6. registra una observación cuando el paciente no cumplió la preparación', async () => {
    await capturarOrden(preview({ conflictos: ['El paciente no cumplió el ayuno de 8 horas'] }));
    const panel = await screen.findByRole('region', PANEL);
    const observacion = within(panel).getByLabelText(/observación/i);

    fireEvent.change(observacion, { target: { value: 'Paciente no ayunó' } });
    fireEvent.click(within(panel).getByRole('checkbox', { name: /Confirmo que revisé/i }));
    await confirmarOrden();

    const envio = (api.post as any).mock.calls.find(([url]: [string]) => url === '/orders');
    expect(JSON.stringify(envio?.[1] ?? {})).toContain('Paciente no ayunó');
  });

  it('7. avisa en el panel que un estudio externo puede tardar más', async () => {
    await capturarOrden(preview({
      externos: [{
        code: 'HBA001',
        name: 'Hemoglobina glucosilada (HbA1c)',
        laboratorio: 'Laboratorio Referencia Nacional',
        dias: 3,
      }],
    }));
    const panel = await screen.findByRole('region', PANEL);

    expect(within(panel).getByText(/El resultado puede tardar más/)).toBeInTheDocument();
    expect(within(panel).getByText(/3 días/)).toBeInTheDocument();
  });
});
