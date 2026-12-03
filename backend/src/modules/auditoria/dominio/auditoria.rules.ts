import { createHash } from 'node:crypto';
import type { Sesion } from '../../../auth/dominio/sesion';
import { FiltroAuditoriaInvalidoError } from './auditoria.errors';
import {
  MODULOS_AUDITADOS,
  type ActorAuditoria,
  type CabezaCadena,
  type CambioAuditado,
  type ContenidoAuditoria,
  type DatosAuditados,
  type EventoAuditoria,
  type FiltroAuditoria,
  type Integridad,
  type ModuloAuditado,
  type RegistroAuditoria,
  type RegistroVisible,
} from './auditoria.types';

/** Hash "anterior" del primer registro de cada laboratorio. */
export const HASH_INICIAL = '0'.repeat(64);
export const POR_PAGINA = 25;
export const LARGO_RESUMEN = 500;

export function actorDeSesion(sesion: Sesion): ActorAuditoria {
  return {
    usuarioId: sesion.usuarioId ?? null,
    nombre: sesion.nombre,
    rol: sesion.rol ?? null,
    sucursalId: sesion.sucursalId ?? null,
  };
}

export function puedeConsultarBitacora(sesion: Sesion): boolean {
  return sesion.rol === 'admin';
}

/** JSON con las llaves ordenadas: el mismo dato produce siempre el mismo texto (y el mismo hash). */
export function jsonCanonico(valor: unknown): string {
  if (valor === undefined) return 'null';
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor);
  if (valor instanceof Date) return JSON.stringify(valor.toISOString());
  if (Array.isArray(valor)) {
    const partes: string[] = [];
    for (const elemento of valor) partes.push(jsonCanonico(elemento));
    return `[${partes.join(',')}]`;
  }
  const objeto = valor as Record<string, unknown>;
  const partes: string[] = [];
  for (const llave of Object.keys(objeto).sort()) {
    if (objeto[llave] === undefined) continue;
    partes.push(`${JSON.stringify(llave)}:${jsonCanonico(objeto[llave])}`);
  }
  return `{${partes.join(',')}}`;
}

export function serializarDatos(datos: DatosAuditados | null): string | null {
  if (datos === null) return null;
  return jsonCanonico(datos);
}

export function leerDatos(texto: string | null): DatosAuditados | null {
  if (texto === null) return null;
  try {
    const valor: unknown = JSON.parse(texto);
    if (valor !== null && typeof valor === 'object' && !Array.isArray(valor)) return valor as DatosAuditados;
    return { valor };
  } catch {
    return { valor: texto };
  }
}

export function recortar(texto: string, largo: number = LARGO_RESUMEN): string {
  const limpio = texto.trim();
  if (limpio.length <= largo) return limpio;
  return `${limpio.slice(0, largo - 1)}…`;
}

export function calcularHash(contenido: ContenidoAuditoria, hashAnterior: string): string {
  const texto = jsonCanonico({
    tenantId: contenido.tenantId,
    secuencia: contenido.secuencia,
    usuarioId: contenido.usuarioId,
    usuario: contenido.usuario,
    rol: contenido.rol,
    sucursalId: contenido.sucursalId,
    sucursal: contenido.sucursal,
    modulo: contenido.modulo,
    accion: contenido.accion,
    entidad: contenido.entidad,
    entidadId: contenido.entidadId,
    ordenId: contenido.ordenId,
    folio: contenido.folio,
    resumen: contenido.resumen,
    antes: contenido.antes,
    despues: contenido.despues,
    fecha: contenido.fecha.toISOString(),
  });
  return createHash('sha256').update(`${hashAnterior}|${texto}`).digest('hex');
}

/**
 * Recorre la cadena completa de un laboratorio. Detecta registros modificados (el hash no coincide),
 * borrados o insertados a mano (la secuencia salta o el eslabón no apunta al anterior) y truncados
 * al final (la cabeza de la cadena dice que hay más registros de los que existen).
 */
export function verificarCadena(
  registros: RegistroAuditoria[],
  cabeza: CabezaCadena | null,
  protegidaEnBaseDeDatos: boolean,
  ahora: Date,
): Integridad {
  const ordenados = [...registros].sort((a, b) => a.secuencia - b.secuencia);
  let anterior = HASH_INICIAL;
  let problema: Integridad['problema'] = null;

  for (let indice = 0; indice < ordenados.length && problema === null; indice++) {
    const registro = ordenados[indice];
    const esperada = indice + 1;
    if (registro.secuencia !== esperada) {
      problema = { secuencia: esperada, motivo: `Falta el registro ${esperada} de la bitácora.` };
    } else if (registro.hashAnterior !== anterior) {
      problema = { secuencia: registro.secuencia, motivo: `El registro ${registro.secuencia} no está encadenado con el anterior.` };
    } else if (calcularHash(registro, registro.hashAnterior) !== registro.hash) {
      problema = { secuencia: registro.secuencia, motivo: `El registro ${registro.secuencia} fue alterado después de guardarse.` };
    }
    anterior = registro.hash;
  }

  if (problema === null && cabeza !== null) {
    if (cabeza.secuencia !== ordenados.length || (ordenados.length > 0 && cabeza.hash !== anterior)) {
      problema = {
        secuencia: cabeza.secuencia,
        motivo: `La bitácora debería tener ${cabeza.secuencia} registros y tiene ${ordenados.length}.`,
      };
    }
  }
  if (problema === null && cabeza === null && ordenados.length > 0) {
    problema = { secuencia: null, motivo: 'La bitácora tiene registros pero no tiene cabeza de cadena.' };
  }

  let ultimoHash: string | null = null;
  if (ordenados.length > 0) ultimoHash = ordenados[ordenados.length - 1].hash;

  return {
    integra: problema === null,
    totalRegistros: ordenados.length,
    protegidaEnBaseDeDatos,
    ultimoHash,
    problema,
    verificadaEn: ahora,
  };
}

function iguales(a: unknown, b: unknown): boolean {
  return jsonCanonico(a) === jsonCanonico(b);
}

/** Qué campos cambiaron entre el estado anterior y el nuevo (solo primer nivel). */
export function cambiosEntre(antes: DatosAuditados | null, despues: DatosAuditados | null): CambioAuditado[] {
  const llaves = new Set<string>();
  for (const llave of Object.keys(antes ?? {})) llaves.add(llave);
  for (const llave of Object.keys(despues ?? {})) llaves.add(llave);

  const cambios: CambioAuditado[] = [];
  for (const campo of [...llaves].sort()) {
    const valorAntes = antes === null ? null : (antes[campo] ?? null);
    const valorDespues = despues === null ? null : (despues[campo] ?? null);
    if (!iguales(valorAntes, valorDespues)) cambios.push({ campo, antes: valorAntes, despues: valorDespues });
  }
  return cambios;
}

/** "Laura Méndez" → "laura.mendez" cuando el usuario ya no existe o no tiene correo. */
export function cuentaDeNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

export function aVisible(registro: RegistroAuditoria): RegistroVisible {
  const antes = leerDatos(registro.antes);
  const despues = leerDatos(registro.despues);
  return {
    id: registro.id,
    secuencia: registro.secuencia,
    fecha: registro.fecha,
    usuarioId: registro.usuarioId,
    usuario: registro.usuario,
    cuenta: registro.cuenta ?? cuentaDeNombre(registro.usuario),
    rol: registro.rol,
    sucursal: registro.sucursal,
    modulo: registro.modulo,
    accion: registro.accion,
    entidad: registro.entidad,
    entidadId: registro.entidadId,
    ordenId: registro.ordenId,
    folio: registro.folio,
    resumen: registro.resumen,
    antes,
    despues,
    cambios: cambiosEntre(antes, despues),
    hash: registro.hash,
  };
}

function texto(valor: unknown): string {
  if (valor === undefined || valor === null) return '';
  if (typeof valor !== 'string') return String(valor);
  return valor.trim();
}

function fecha(valor: unknown, campo: string, finDelDia: boolean): Date | null {
  const limpio = texto(valor);
  if (limpio === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    throw new FiltroAuditoriaInvalidoError(`La fecha "${campo}" debe tener el formato AAAA-MM-DD.`);
  }
  const [anio, mes, dia] = limpio.split('-').map(Number);
  const resultado = finDelDia ? new Date(anio, mes - 1, dia, 23, 59, 59, 999) : new Date(anio, mes - 1, dia, 0, 0, 0, 0);
  if (resultado.getFullYear() !== anio || resultado.getMonth() !== mes - 1 || resultado.getDate() !== dia) {
    throw new FiltroAuditoriaInvalidoError(`La fecha "${campo}" no existe.`);
  }
  return resultado;
}

function entero(valor: unknown, campo: string): number | null {
  const limpio = texto(valor);
  if (limpio === '') return null;
  const numero = Number(limpio);
  if (!Number.isSafeInteger(numero) || numero <= 0) {
    throw new FiltroAuditoriaInvalidoError(`El filtro "${campo}" debe ser un número entero positivo.`);
  }
  return numero;
}

export function leerFiltro(consulta: Record<string, unknown>): FiltroAuditoria {
  const usuario = texto(consulta.usuario);
  const sucursal = texto(consulta.sucursal);
  const modulo = texto(consulta.modulo);
  if (modulo !== '' && modulo !== 'todos' && !(MODULOS_AUDITADOS as readonly string[]).includes(modulo)) {
    throw new FiltroAuditoriaInvalidoError(`El módulo "${modulo}" no existe en la bitácora.`);
  }
  const desde = fecha(consulta.desde, 'desde', false);
  const hasta = fecha(consulta.hasta, 'hasta', true);
  if (desde !== null && hasta !== null && desde > hasta) {
    throw new FiltroAuditoriaInvalidoError('La fecha "desde" no puede ser posterior a "hasta".');
  }

  return {
    usuario: usuario === '' || usuario === 'todos' ? null : usuario,
    sucursal: sucursal === '' || sucursal === 'todas' ? null : sucursal,
    modulo: modulo === '' || modulo === 'todos' ? null : (modulo as ModuloAuditado),
    ordenId: entero(consulta.orden, 'orden'),
    desde,
    hasta,
    pagina: entero(consulta.pagina, 'pagina') ?? 1,
    porPagina: POR_PAGINA,
  };
}

/** Usuario y sucursal ya confirmados contra la base. */
export interface ActorResuelto {
  usuarioId: number | null;
  usuario: string;
  rol: string | null;
  sucursalId: number | null;
  sucursal: string | null;
}

export type RegistroNuevo = ContenidoAuditoria & { hashAnterior: string; hash: string };

/** Arma el siguiente eslabón de la cadena a partir del último (o del inicio si es el primero). */
export function encadenar(
  tenantId: number,
  cabeza: CabezaCadena | null,
  actor: ActorResuelto,
  evento: EventoAuditoria,
  fecha: Date,
): RegistroNuevo {
  const hashAnterior = cabeza === null || cabeza.secuencia === 0 ? HASH_INICIAL : cabeza.hash;
  const contenido: ContenidoAuditoria = {
    tenantId,
    secuencia: (cabeza?.secuencia ?? 0) + 1,
    usuarioId: actor.usuarioId,
    usuario: recortar(actor.usuario || 'Usuario sin nombre', 150),
    rol: actor.rol,
    sucursalId: actor.sucursalId,
    sucursal: actor.sucursal === null ? null : recortar(actor.sucursal, 100),
    modulo: evento.modulo,
    accion: recortar(evento.accion, 60),
    entidad: recortar(evento.entidad, 40),
    entidadId: evento.entidadId,
    ordenId: evento.ordenId,
    folio: evento.folio,
    resumen: recortar(evento.resumen),
    antes: serializarDatos(evento.antes),
    despues: serializarDatos(evento.despues),
    // La base guarda milisegundos (DATETIME(3)); se fija aquí para que el hash coincida al releerla.
    fecha: new Date(Math.floor(fecha.getTime())),
  };
  return { ...contenido, hashAnterior, hash: calcularHash(contenido, hashAnterior) };
}

export function totalDePaginas(total: number, porPagina: number): number {
  if (total === 0) return 1;
  return Math.ceil(total / porPagina);
}
