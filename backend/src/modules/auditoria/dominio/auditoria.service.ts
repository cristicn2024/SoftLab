import type { Sesion } from '../../../auth/dominio/sesion';
import { BitacoraSoloAdministradorError } from './auditoria.errors';
import type { AuditoriaRepository } from './auditoria.repository';
import { aVisible, puedeConsultarBitacora, totalDePaginas, verificarCadena } from './auditoria.rules';
import type { FiltroAuditoria, Integridad, PaginaAuditoria, RegistroVisible } from './auditoria.types';

export class AuditoriaService {
  constructor(private readonly repositorio: AuditoriaRepository) {}

  async listar(sesion: Sesion, filtro: FiltroAuditoria): Promise<PaginaAuditoria> {
    if (!puedeConsultarBitacora(sesion)) throw new BitacoraSoloAdministradorError();

    const { registros, total } = await this.repositorio.listar(sesion.tenantId, filtro);
    const [usuarios, sucursales] = await Promise.all([
      this.repositorio.usuarios(sesion.tenantId),
      this.repositorio.sucursales(sesion.tenantId),
    ]);
    const visibles: RegistroVisible[] = [];
    for (const registro of registros) visibles.push(aVisible(registro));

    return {
      registros: visibles,
      total,
      pagina: filtro.pagina,
      paginas: totalDePaginas(total, filtro.porPagina),
      usuarios,
      sucursales,
    };
  }

  async verificarIntegridad(sesion: Sesion, ahora: Date = new Date()): Promise<Integridad> {
    if (!puedeConsultarBitacora(sesion)) throw new BitacoraSoloAdministradorError();
    const cadena = await this.repositorio.cadena(sesion.tenantId);
    return verificarCadena(cadena.registros, cadena.cabeza, cadena.protegidaEnBaseDeDatos, ahora);
  }
}
