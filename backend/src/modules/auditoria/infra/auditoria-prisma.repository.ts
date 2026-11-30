import { Injectable } from '@nestjs/common';
import type { AuditLog, Prisma } from '@prisma/client';
import { TRIGGERS_BITACORA } from './bitacora-triggers';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditoriaRepository } from '../dominio/auditoria.repository';
import type { CadenaAuditoria, FiltroAuditoria, RegistroAuditoria } from '../dominio/auditoria.types';

function aRegistro(fila: AuditLog): RegistroAuditoria {
  return {
    id: fila.id,
    tenantId: fila.tenantId,
    secuencia: fila.sequence,
    usuarioId: fila.userId,
    usuario: fila.userName,
    rol: fila.userRole,
    sucursalId: fila.branchId,
    sucursal: fila.branchName,
    modulo: fila.module,
    accion: fila.action,
    entidad: fila.entity,
    entidadId: fila.entityId,
    ordenId: fila.orderId,
    folio: fila.folio,
    resumen: fila.summary,
    antes: fila.before,
    despues: fila.after,
    fecha: fila.occurredAt,
    hashAnterior: fila.prevHash,
    hash: fila.hash,
  };
}

function condiciones(tenantId: number, filtro: FiltroAuditoria): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = { tenantId };
  if (filtro.usuario !== null) where.userName = filtro.usuario;
  if (filtro.sucursal !== null) where.branchName = filtro.sucursal;
  if (filtro.modulo !== null) where.module = filtro.modulo;
  if (filtro.ordenId !== null) where.orderId = filtro.ordenId;
  if (filtro.desde !== null || filtro.hasta !== null) {
    where.occurredAt = {};
    if (filtro.desde !== null) where.occurredAt.gte = filtro.desde;
    if (filtro.hasta !== null) where.occurredAt.lte = filtro.hasta;
  }
  return where;
}

@Injectable()
export class AuditoriaPrismaRepository implements AuditoriaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listar(tenantId: number, filtro: FiltroAuditoria): Promise<{ registros: RegistroAuditoria[]; total: number }> {
    const where = condiciones(tenantId, filtro);
    const [filas, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { sequence: 'desc' },
        skip: (filtro.pagina - 1) * filtro.porPagina,
        take: filtro.porPagina,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    const ids = new Set<number>();
    for (const fila of filas) if (fila.userId !== null) ids.add(fila.userId);
    const cuentas = new Map<number, string>();
    if (ids.size > 0) {
      const usuarios = await this.prisma.user.findMany({
        where: { tenantId, id: { in: [...ids] } },
        select: { id: true, email: true },
      });
      for (const usuario of usuarios) cuentas.set(usuario.id, usuario.email.split('@')[0]);
    }

    const registros: RegistroAuditoria[] = [];
    for (const fila of filas) {
      const registro = aRegistro(fila);
      if (fila.userId !== null && cuentas.has(fila.userId)) registro.cuenta = cuentas.get(fila.userId);
      registros.push(registro);
    }
    return { registros, total };
  }

  async sucursales(tenantId: number): Promise<string[]> {
    const filas = await this.prisma.auditLog.findMany({
      where: { tenantId, branchName: { not: null } },
      distinct: ['branchName'],
      select: { branchName: true },
      orderBy: { branchName: 'asc' },
    });
    const nombres: string[] = [];
    for (const fila of filas) if (fila.branchName !== null) nombres.push(fila.branchName);
    return nombres;
  }

  async usuarios(tenantId: number): Promise<string[]> {
    const filas = await this.prisma.auditLog.findMany({
      where: { tenantId },
      distinct: ['userName'],
      select: { userName: true },
      orderBy: { userName: 'asc' },
    });
    const nombres: string[] = [];
    for (const fila of filas) nombres.push(fila.userName);
    return nombres;
  }

  async cadena(tenantId: number): Promise<CadenaAuditoria> {
    const [filas, cabeza, triggers] = await Promise.all([
      this.prisma.auditLog.findMany({ where: { tenantId }, orderBy: { sequence: 'asc' } }),
      this.prisma.auditChainHead.findUnique({ where: { tenantId } }),
      this.prisma.$queryRaw<{ nombre: string }[]>`
        SELECT TRIGGER_NAME AS nombre FROM information_schema.TRIGGERS
        WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = 'audit_logs'`,
    ]);

    const registros: RegistroAuditoria[] = [];
    for (const fila of filas) registros.push(aRegistro(fila));

    const instalados = new Set<string>();
    for (const trigger of triggers) instalados.add(trigger.nombre);
    let protegida = true;
    for (const nombre of TRIGGERS_BITACORA) {
      if (!instalados.has(nombre)) protegida = false;
    }

    return {
      registros,
      cabeza: cabeza === null ? null : { secuencia: cabeza.sequence, hash: cabeza.lastHash },
      protegidaEnBaseDeDatos: protegida,
    };
  }
}
