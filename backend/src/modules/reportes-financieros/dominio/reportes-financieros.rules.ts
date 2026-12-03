import { FechaInvalidaError, RangoInvalidoError, RangoMuyLargoError } from './reportes-financieros.errors';
import type { Agrupacion, MetodoDePago, PuntoDeSerie } from './reportes-financieros.types';

export const ETIQUETA_METODO: Record<MetodoDePago, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
};

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** Máximo de días por vista, para que la gráfica siga siendo legible. */
const DIAS_MAXIMOS: Record<Agrupacion, { dias: number; texto: string }> = {
  daily: { dias: 92, texto: 'hasta 3 meses para la vista diaria' },
  weekly: { dias: 731, texto: 'hasta 2 años para la vista semanal' },
  monthly: { dias: 3653, texto: 'hasta 10 años para la vista mensual' },
  annual: { dias: 7305, texto: 'hasta 20 años para la vista anual' },
};

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

export function fechaClave(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

/** "2026-03-05" -> 5 de marzo a las 00:00 en hora local del servidor. */
export function leerFecha(texto: string): Date {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) throw new FechaInvalidaError();
  const fecha = new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  if (fechaClave(fecha) !== texto) throw new FechaInvalidaError();
  return fecha;
}

export function sumarDias(fecha: Date, dias: number): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
}

/** Rango [inicio, fin) a partir de fechas inclusivas. */
export function rangoDeConsulta(from: string, to: string, agrupacion: Agrupacion): { inicio: Date; fin: Date } {
  const inicio = leerFecha(from);
  const ultimoDia = leerFecha(to);
  if (inicio.getTime() > ultimoDia.getTime()) throw new RangoInvalidoError();
  const fin = sumarDias(ultimoDia, 1);
  const dias = Math.round((fin.getTime() - inicio.getTime()) / 86_400_000);
  const limite = DIAS_MAXIMOS[agrupacion];
  if (dias > limite.dias) throw new RangoMuyLargoError(limite.texto);
  return { inicio, fin };
}

/** Mismo rango un año antes (29 feb pasa a 28 feb). */
export function mismoRangoAnioAnterior(inicio: Date, fin: Date): { inicio: Date; fin: Date } {
  const restarAnio = (fecha: Date) => {
    const destino = new Date(fecha.getFullYear() - 1, fecha.getMonth(), 1);
    const ultimo = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
    return new Date(destino.getFullYear(), destino.getMonth(), Math.min(fecha.getDate(), ultimo));
  };
  return { inicio: restarAnio(inicio), fin: restarAnio(fin) };
}

function lunesDe(fecha: Date): Date {
  const dia = (fecha.getDay() + 6) % 7;
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() - dia);
}

/** Inicio del periodo al que pertenece la fecha. */
export function inicioDePeriodo(fecha: Date, agrupacion: Agrupacion): Date {
  if (agrupacion === 'daily') return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  if (agrupacion === 'weekly') return lunesDe(fecha);
  if (agrupacion === 'monthly') return new Date(fecha.getFullYear(), fecha.getMonth(), 1);
  return new Date(fecha.getFullYear(), 0, 1);
}

function siguientePeriodo(fecha: Date, agrupacion: Agrupacion): Date {
  if (agrupacion === 'daily') return sumarDias(fecha, 1);
  if (agrupacion === 'weekly') return sumarDias(fecha, 7);
  if (agrupacion === 'monthly') return new Date(fecha.getFullYear(), fecha.getMonth() + 1, 1);
  return new Date(fecha.getFullYear() + 1, 0, 1);
}

function etiqueta(fecha: Date, agrupacion: Agrupacion, variosAnios: boolean): string {
  const mes = MESES[fecha.getMonth()];
  if (agrupacion === 'annual') return String(fecha.getFullYear());
  if (agrupacion === 'monthly') return variosAnios ? `${mes} ${String(fecha.getFullYear()).slice(2)}` : mes;
  const texto = `${dosDigitos(fecha.getDate())} ${mes.toLowerCase()}`;
  return agrupacion === 'weekly' ? `Sem. ${texto}` : texto;
}

/** Todos los periodos del rango, en orden y en cero, para que la gráfica no tenga huecos. */
export function periodosVacios(inicio: Date, fin: Date, agrupacion: Agrupacion): PuntoDeSerie[] {
  const variosAnios = inicio.getFullYear() !== sumarDias(fin, -1).getFullYear();
  const puntos: PuntoDeSerie[] = [];
  for (let actual = inicioDePeriodo(inicio, agrupacion); actual < fin; actual = siguientePeriodo(actual, agrupacion)) {
    puntos.push({ clave: fechaClave(actual), etiqueta: etiqueta(actual, agrupacion, variosAnios), ingresos: 0 });
  }
  return puntos;
}

export function aPesos(centavos: number): number {
  return Math.round(centavos) / 100;
}

export function porcentaje(parte: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((parte / total) * 1000) / 10;
}
