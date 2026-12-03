import type { AuditoriaRepository } from './auditoria.repository';
import { encadenar, type ActorResuelto } from './auditoria.rules';
import type { CabezaCadena, CadenaAuditoria, EventoAuditoria, FiltroAuditoria, RegistroAuditoria } from './auditoria.types';

export const LAURA: ActorResuelto = { usuarioId: 1, usuario: 'Laura Méndez', rol: 'admin', sucursalId: 1, sucursal: 'Clínica Central' };
export const ANDREA: ActorResuelto = { usuarioId: 4, usuario: 'Andrea Ruiz', rol: 'chemist', sucursalId: 2, sucursal: 'Clínica Norte' };

export function cobro(ordenId: number, pagado: string): EventoAuditoria {
  return {
    modulo: 'cobro',
    accion: 'Registró cobro',
    entidad: 'orden',
    entidadId: ordenId,
    ordenId,
    folio: `SL-${ordenId}`,
    resumen: `Registró pago: Efectivo · $${pagado}`,
    antes: { pagado: '0.00', total: pagado },
    despues: { pagado, total: pagado, pagos: [{ metodo: 'cash', monto: pagado, referencia: null }] },
  };
}

export function modificacion(ordenId: number, resultadoId: number, antes: string, despues: string): EventoAuditoria {
  return {
    modulo: 'resultados',
    accion: 'Modificó resultado',
    entidad: 'resultado',
    entidadId: resultadoId,
    ordenId,
    folio: `SL-${ordenId}`,
    resumen: `Glucosa en ayuno: ${antes} → ${despues}`,
    antes: { parametro: 'Glucosa en ayuno', valor: antes, bandera: 'Normal' },
    despues: { parametro: 'Glucosa en ayuno', valor: despues, bandera: 'H' },
  };
}

/** Bitácora en memoria que encadena igual que la real. */
export class FakeAuditoriaRepository implements AuditoriaRepository {
  readonly registros: RegistroAuditoria[] = [];
  readonly cabezas = new Map<number, CabezaCadena>();
  protegida = true;
  private siguienteId = 0;

  registrar(tenantId: number, actor: ActorResuelto, evento: EventoAuditoria, fecha: Date): RegistroAuditoria {
    const nuevo = encadenar(tenantId, this.cabezas.get(tenantId) ?? null, actor, evento, fecha);
    this.siguienteId += 1;
    const registro: RegistroAuditoria = { ...nuevo, id: this.siguienteId };
    this.registros.push(registro);
    this.cabezas.set(tenantId, { secuencia: registro.secuencia, hash: registro.hash });
    return registro;
  }

  private delLaboratorio(tenantId: number): RegistroAuditoria[] {
    return this.registros.filter((registro) => registro.tenantId === tenantId);
  }

  async listar(tenantId: number, filtro: FiltroAuditoria): Promise<{ registros: RegistroAuditoria[]; total: number }> {
    const filtrados = this.delLaboratorio(tenantId)
      .filter((r) => filtro.usuario === null || r.usuario === filtro.usuario)
      .filter((r) => filtro.sucursal === null || r.sucursal === filtro.sucursal)
      .filter((r) => filtro.modulo === null || r.modulo === filtro.modulo)
      .filter((r) => filtro.ordenId === null || r.ordenId === filtro.ordenId)
      .filter((r) => filtro.desde === null || r.fecha >= filtro.desde)
      .filter((r) => filtro.hasta === null || r.fecha <= filtro.hasta)
      .sort((a, b) => b.secuencia - a.secuencia);
    const inicio = (filtro.pagina - 1) * filtro.porPagina;
    return { registros: filtrados.slice(inicio, inicio + filtro.porPagina), total: filtrados.length };
  }

  async usuarios(tenantId: number): Promise<string[]> {
    return [...new Set(this.delLaboratorio(tenantId).map((r) => r.usuario))].sort();
  }

  async sucursales(tenantId: number): Promise<string[]> {
    const nombres = new Set<string>();
    for (const r of this.delLaboratorio(tenantId)) if (r.sucursal !== null) nombres.add(r.sucursal);
    return [...nombres].sort();
  }

  async cadena(tenantId: number): Promise<CadenaAuditoria> {
    return {
      registros: this.delLaboratorio(tenantId).map((r) => ({ ...r })),
      cabeza: this.cabezas.get(tenantId) ?? null,
      protegidaEnBaseDeDatos: this.protegida,
    };
  }
}
