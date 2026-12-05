// Ayudas para las pruebas del asistente de Nueva orden. El archivo de prueba debe llamar a
// vi.mock('../../services/api') (o la ruta equivalente) para que `api` sea un mock.
import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Mock } from 'vitest';
import { api } from '../services/api';
import { OrderCapturePage } from '../pages/OrderCapturePage';
import { renderConUsuario } from './usuario';

export const PACIENTE = {
  id: 1,
  firstName: 'Ana',
  lastName: 'QA',
  patientCode: 'P-1',
  birthDate: '1990-01-01',
  gender: 'F',
};

export const ESTUDIO = {
  id: 10,
  type: 'TEST',
  code: 'GLU',
  name: 'Glucosa en ayuno',
  price: 250,
  genderRestriction: 'BOTH',
  includedTestIds: [10],
};

export function vistaPrevia(overrides: Record<string, unknown> = {}, incompatibleStudies: unknown[] = []) {
  return {
    patientGender: 'F',
    indications: {
      studies: [{ id: 10, code: 'GLU', name: 'Glucosa en ayuno' }],
      muestras: [],
      ayunos: [{ horas: 8, texto: 'Ayuno 8 horas', estudios: ['Glucosa en ayuno'] }],
      preparacion: [],
      medicamentos: [],
      adicionales: [],
      conflictos: [],
      externos: [],
      ...overrides,
    },
    incompatibleStudies,
  };
}

interface OpcionesApi {
  preview?: unknown;
  conceptos?: unknown[];
  medicos?: unknown[];
  errorMedicos?: unknown;
  respuestaOrden?: unknown;
}

export function simularApi(opciones: OpcionesApi = {}) {
  const { preview = vistaPrevia(), conceptos = [ESTUDIO], medicos = [], errorMedicos, respuestaOrden } = opciones;
  (api.get as unknown as Mock<(url: string) => Promise<unknown>>).mockImplementation((url: string) => {
    if (url.includes('/patients')) return Promise.resolve({ data: [PACIENTE] });
    if (url.includes('/branches')) return Promise.resolve({ data: [{ id: 1, name: 'Sucursal Central' }] });
    if (url.includes('/doctors')) return errorMedicos ? Promise.reject(errorMedicos) : Promise.resolve({ data: medicos });
    if (url.includes('/check-open')) return Promise.resolve({ data: { hasOpenOrder: false } });
    if (url.includes('/concepts/search')) return Promise.resolve({ data: conceptos });
    return Promise.resolve({ data: [] });
  });
  (api.post as unknown as Mock<(url: string) => Promise<unknown>>).mockImplementation((url: string) => {
    if (url.includes('/indications/preview')) return Promise.resolve({ data: preview });
    if (url === '/orders') {
      return Promise.resolve({ data: respuestaOrden ?? { success: true, folio: 'ORD-20261119-0001', orderId: 55, shipmentFolios: [] } });
    }
    return Promise.resolve({ data: {} });
  });
}

export async function esperar() {
  await act(async () => { await Promise.resolve(); });
}

export async function renderNuevaOrden() {
  await act(async () => {
    renderConUsuario(<MemoryRouter><OrderCapturePage /></MemoryRouter>);
  });
}

export async function siguiente() {
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  await esperar();
}

export async function elegirPaciente() {
  fireEvent.change(screen.getByPlaceholderText('Buscar por nombre o clave'), { target: { value: 'Ana' } });
  await esperar();
  fireEvent.change(screen.getByRole('combobox', { name: 'Seleccionar paciente' }), { target: { value: '1' } });
  await esperar();
}

export async function agregarEstudio(clave = 'GLU') {
  fireEvent.change(screen.getByPlaceholderText('Busca por clave o nombre'), { target: { value: clave } });
  await esperar();
  const resultado = await screen.findByText((_, element) =>
    element?.tagName.toLowerCase() === 'li' && (element.textContent ?? '').includes(`[${clave}]`)
  );
  fireEvent.click(resultado);
  await esperar();
}

// Recorre el asistente hasta el paso de Estudios con un estudio agregado.
export async function capturarHastaEstudios() {
  await renderNuevaOrden();
  await elegirPaciente();
  await siguiente(); // → Médico
  await siguiente(); // → Estudios
  await agregarEstudio();
}

// Recorre el asistente hasta el paso de Indicaciones.
export async function capturarHastaIndicaciones() {
  await capturarHastaEstudios();
  await siguiente(); // → Indicaciones
}
