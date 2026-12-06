import { screen, fireEvent, within } from '@testing-library/react';

import { api } from '../../services/api';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import {
  ESTUDIO,
  PACIENTE,
  agregarEstudio,
  capturarHastaEstudios,
  capturarHastaIndicaciones,
  elegirPaciente,
  esperar,
  renderNuevaOrden,
  siguiente,
  simularApi,
  vistaPrevia,
} from '../../test/nuevaOrden';

vi.mock('../../services/api');

function pasoActual() {
  const indicador = screen.getByRole('navigation', { name: 'Pasos de la nueva orden' });
  return within(indicador).getByRole('button', { current: 'step' });
}

describe('HU-07: OrderCapturePage como asistente (Frontend)', () => {

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('inicia en el paso Paciente con el indicador de progreso de 5 pasos', async () => {
    simularApi();
    await renderNuevaOrden();

    expect(screen.getByText(/Paso 1 de 5/)).toBeInTheDocument();
    expect(pasoActual()).toHaveAccessibleName(/Paso 1: Paciente/);
    const indicador = screen.getByRole('navigation', { name: 'Pasos de la nueva orden' });
    expect(within(indicador).getAllByRole('button')).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Anterior' })).not.toBeInTheDocument();
  });

  it('no avanza del paso Paciente sin elegir paciente', async () => {
    simularApi();
    await renderNuevaOrden();

    await siguiente();

    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona un paciente para continuar.');
    expect(pasoActual()).toHaveAccessibleName(/Paso 1: Paciente/);
  });

  it('no deja saltar con el indicador a un paso cuyo paso previo está incompleto', async () => {
    simularApi();
    await renderNuevaOrden();

    expect(screen.getByRole('button', { name: /Paso 3: Estudios/ })).toBeDisabled();
  });

  it('no avanza del paso Estudios sin estudios en la orden', async () => {
    simularApi();
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();
    await siguiente();

    expect(screen.getByText(/Aún no hay estudios en esta orden/i)).toBeInTheDocument();
    await siguiente();

    expect(screen.getByRole('alert')).toHaveTextContent('Agrega al menos un estudio o perfil a la orden.');
    expect(pasoActual()).toHaveAccessibleName(/Paso 3: Estudios/);
  });

  it('debe advertir si se intenta agregar un estudio duplicado', async () => {
    simularApi({ conceptos: [{ ...ESTUDIO, code: 'BH', name: 'Biometría Hemática' }] });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();
    await siguiente();

    await agregarEstudio('BH');
    expect(within(screen.getByRole('table')).getByText('Biometría Hemática')).toBeInTheDocument();

    await agregarEstudio('BH');

    expect(await screen.findByText(/ya fue agregado a la orden/i)).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(2); // Encabezado + un estudio
  });

  it('permite regresar a pasos anteriores sin perder lo capturado', async () => {
    simularApi({ medicos: [{ id: 3, name: 'Dra. Patricia Ruiz' }] });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();
    fireEvent.change(screen.getByRole('combobox', { name: 'Médico solicitante' }), { target: { value: '3' } });
    await siguiente();
    await agregarEstudio();

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    await esperar();
    expect(screen.getByRole('combobox', { name: 'Médico solicitante' })).toHaveValue('3');

    fireEvent.click(screen.getByRole('button', { name: /Paso 1: Paciente/ }));
    await esperar();
    expect(screen.getByRole('combobox', { name: 'Seleccionar paciente' })).toHaveValue(String(PACIENTE.id));

    fireEvent.click(screen.getByRole('button', { name: /Paso 3: Estudios/ }));
    await esperar();
    expect(within(screen.getByRole('table')).getByText('Glucosa en ayuno')).toBeInTheDocument();
  });

  it('muestra el listado completo de estudios y perfiles sin escribir en el buscador', async () => {
    const PERFIL = { id: 20, type: 'PROFILE', code: 'QS', name: 'Química sanguínea', price: 480, genderRestriction: 'BOTH', includedTestIds: [10, 11] };
    const BH = { ...ESTUDIO, id: 11, code: 'BH', name: 'Biometría hemática', includedTestIds: [11] };
    simularApi({ conceptos: [BH, ESTUDIO, PERFIL] });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();
    await siguiente();

    expect(api.get).toHaveBeenCalledWith('/concepts');
    const listado = screen.getByRole('listbox', { name: 'Estudios y perfiles' });
    expect(within(listado).getAllByRole('option')).toHaveLength(3);
    expect(screen.getByText('3 conceptos disponibles')).toBeInTheDocument();

    fireEvent.click(within(listado).getByRole('option', { name: /Química sanguínea/ }));
    await esperar();
    expect(within(screen.getByRole('table')).getByText('Química sanguínea')).toBeInTheDocument();
    expect(within(listado).getByRole('option', { name: /Química sanguínea/ })).toHaveTextContent('✓ Agregado');
  });

  it('el buscador filtra el listado sin importar acentos y Enter agrega el resaltado', async () => {
    const BH = { ...ESTUDIO, id: 11, code: 'BH', name: 'Biometría hemática', includedTestIds: [11] };
    simularApi({ conceptos: [BH, ESTUDIO] });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();
    await siguiente();

    const buscador = screen.getByPlaceholderText('Busca por clave o nombre');
    fireEvent.change(buscador, { target: { value: 'biometria' } });
    const listado = screen.getByRole('listbox', { name: 'Estudios y perfiles' });
    expect(within(listado).getAllByRole('option')).toHaveLength(1);
    expect(screen.getByText('1 de 2 coinciden con «biometria»')).toBeInTheDocument();

    fireEvent.change(buscador, { target: { value: 'zzz' } });
    expect(screen.getByText('Ningún estudio o perfil coincide con la búsqueda.')).toBeInTheDocument();

    fireEvent.change(buscador, { target: { value: '' } });
    fireEvent.keyDown(buscador, { key: 'ArrowDown' });
    fireEvent.keyDown(buscador, { key: 'Enter' });
    await esperar();
    expect(within(screen.getByRole('table')).getByText('Glucosa en ayuno')).toBeInTheDocument();
  });

  it('carga los médicos solicitantes al abrir la pantalla, sin esperar al paciente', async () => {
    simularApi({ medicos: [{ id: 3, name: 'Dra. Patricia Ruiz' }, { id: 4, name: 'Dr. Ernesto Salas' }] });
    await renderNuevaOrden();

    expect(api.get).toHaveBeenCalledWith('/doctors');

    await elegirPaciente();
    await siguiente();
    expect(screen.getByRole('option', { name: 'Dra. Patricia Ruiz' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Dr. Ernesto Salas' })).toBeInTheDocument();
  });

  it('avisa en el paso Médico si no se pudieron consultar los médicos', async () => {
    simularApi({ errorMedicos: { response: { data: { error: { mensaje: 'Error al consultar los médicos solicitantes' } } } } });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();

    expect(screen.getByText('Error al consultar los médicos solicitantes')).toBeInTheDocument();
  });

  it('registra un médico express sin salir del asistente y lo deja seleccionado', async () => {
    simularApi();
    (api.post as any).mockImplementation((url: string) => {
      if (url === '/doctors/express') return Promise.resolve({ data: { id: 9, name: 'Dr. Roberto Salas' } });
      return Promise.resolve({ data: {} });
    });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar médico' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar médico' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Ingresa el nombre del médico.');

    fireEvent.change(screen.getByPlaceholderText('Ej. Dr. Roberto Salas'), { target: { value: 'Dr. Roberto Salas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar médico' }));
    await esperar();

    expect(screen.getByRole('combobox', { name: 'Médico solicitante' })).toHaveValue('9');
  });

  it('exige confirmar las indicaciones con conflicto antes de avanzar (también con F2)', async () => {
    simularApi({ preview: vistaPrevia({ conflictos: ['El paciente no cumplió el ayuno'] }) });
    await capturarHastaIndicaciones();

    await siguiente();
    expect(screen.getAllByRole('alert').some((el) => el.textContent?.includes('Confirma que revisaste las indicaciones con conflicto.'))).toBe(true);
    expect(pasoActual()).toHaveAccessibleName(/Paso 4: Indicaciones/);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Siguiente' }), { key: 'F2' });
    await esperar();
    expect(screen.getByRole('checkbox', { name: /Confirmo que revisé/i })).toBeChecked();

    await siguiente();
    expect(pasoActual()).toHaveAccessibleName(/Paso 5: Confirmación/);
  });

  it('crea la orden con el mismo contenido que antes y ofrece ir al cobro', async () => {
    simularApi({ medicos: [{ id: 3, name: 'Dra. Patricia Ruiz' }] });
    await renderNuevaOrden();
    await elegirPaciente();
    await siguiente();
    fireEvent.change(screen.getByRole('combobox', { name: 'Médico solicitante' }), { target: { value: '3' } });
    await siguiente();
    await agregarEstudio();
    await siguiente();
    await siguiente();

    expect(pasoActual()).toHaveAccessibleName(/Paso 5: Confirmación/);
    expect(screen.getByText(/Dra\. Patricia Ruiz/)).toBeInTheDocument();
    expect(screen.getByText('$250.00', { selector: 'b' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y continuar al cobro' }));
    await esperar();

    const envio = (api.post as any).mock.calls.find(([url]: [string]) => url === '/orders');
    expect(envio?.[1]).toEqual({
      patientId: 1,
      branchId: 1,
      doctorId: 3,
      items: [ESTUDIO],
      totalAmount: 250,
      reviewedInstructionConflicts: false,
      exceptionApprovals: [],
    });
    expect(await screen.findByText('Orden capturada exitosamente')).toBeInTheDocument();
    expect(screen.getByText('ORD-20261119-0001')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al cobro de la orden' })).toHaveAttribute('href', '/ordenes/cobro?orden=55');

    fireEvent.click(screen.getByRole('button', { name: 'Capturar otra orden' }));
    await esperar();
    expect(pasoActual()).toHaveAccessibleName(/Paso 1: Paciente/);
    expect(screen.getByRole('combobox', { name: 'Seleccionar paciente' })).toHaveValue('');
  });

  it('muestra el error del servidor si no se pudo registrar la orden y no pierde lo capturado', async () => {
    simularApi();
    await capturarHastaEstudios();
    await siguiente();
    await siguiente();
    (api.post as any).mockImplementation((url: string) => {
      if (url === '/orders') return Promise.reject({ response: { data: { error: 'El paciente no tiene sucursal asignada' } } });
      return Promise.resolve({ data: {} });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y continuar al cobro' }));
    await esperar();

    expect(screen.getByRole('alert')).toHaveTextContent('El paciente no tiene sucursal asignada');
    expect(screen.getByText('Glucosa en ayuno')).toBeInTheDocument();
  });
});
