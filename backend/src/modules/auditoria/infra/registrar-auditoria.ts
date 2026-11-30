import type { Prisma } from '@prisma/client';
import { encadenar, HASH_INICIAL, type ActorResuelto } from '../dominio/auditoria.rules';
import type { ActorAuditoria, CabezaCadena, EventoAuditoria } from '../dominio/auditoria.types';

type Tx = Prisma.TransactionClient;

async function resolverActor(tx: Tx, tenantId: number, actor: ActorAuditoria, sucursalRespaldoId: number | null): Promise<ActorResuelto> {
  let usuario: { id: number; fullName: string; role: string; branchId: number | null } | null = null;
  const seleccion = { id: true, fullName: true, role: true, branchId: true } as const;
  if (actor.usuarioId !== null) {
    usuario = await tx.user.findFirst({ where: { id: actor.usuarioId, tenantId }, select: seleccion });
  }
  if (usuario === null && actor.nombre.trim() !== '') {
    usuario = await tx.user.findFirst({ where: { tenantId, fullName: actor.nombre.trim() }, select: seleccion, orderBy: { id: 'asc' } });
  }

  // Sucursal: la que manda la sesión, si no la asignada al usuario y, al final, la del registro afectado.
  let sucursal: { id: number; name: string } | null = null;
  for (const candidata of [actor.sucursalId, usuario?.branchId ?? null, sucursalRespaldoId]) {
    if (candidata === null || sucursal !== null) continue;
    sucursal = await tx.branch.findFirst({ where: { id: candidata, tenantId }, select: { id: true, name: true } });
  }

  return {
    usuarioId: usuario?.id ?? null,
    usuario: usuario?.fullName ?? actor.nombre,
    rol: usuario?.role ?? actor.rol,
    sucursalId: sucursal?.id ?? null,
    sucursal: sucursal?.name ?? null,
  };
}

async function bloquearCabeza(tx: Tx, tenantId: number): Promise<CabezaCadena> {
  // Crea la cabeza si es el primer registro del laboratorio y la bloquea hasta el fin de la transacción:
  // dos acciones simultáneas quedan en fila y nunca encadenan sobre el mismo hash.
  await tx.$executeRaw`INSERT INTO audit_chain_heads (tenant_id, sequence, last_hash) VALUES (${tenantId}, 0, ${HASH_INICIAL}) ON DUPLICATE KEY UPDATE tenant_id = tenant_id`;
  const filas = await tx.$queryRaw<{ sequence: number; last_hash: string }[]>`SELECT sequence, last_hash FROM audit_chain_heads WHERE tenant_id = ${tenantId} FOR UPDATE`;
  return { secuencia: Number(filas[0].sequence), hash: filas[0].last_hash };
}

/**
 * HU 7.4 · Registra una acción en la bitácora inviolable. Se llama dentro de la misma transacción
 * que hace el cambio: si la bitácora no se puede escribir, la acción tampoco se guarda.
 */
export async function registrarAuditoria(
  tx: Tx,
  tenantId: number,
  actor: ActorAuditoria,
  evento: EventoAuditoria,
  fecha: Date = new Date(),
): Promise<void> {
  const resuelto = await resolverActor(tx, tenantId, actor, evento.sucursalRespaldoId ?? null);
  const cabeza = await bloquearCabeza(tx, tenantId);
  const registro = encadenar(tenantId, cabeza, resuelto, evento, fecha);

  await tx.auditLog.create({
    data: {
      tenantId,
      sequence: registro.secuencia,
      userId: registro.usuarioId,
      userName: registro.usuario,
      userRole: registro.rol,
      branchId: registro.sucursalId,
      branchName: registro.sucursal,
      module: registro.modulo,
      action: registro.accion,
      entity: registro.entidad,
      entityId: registro.entidadId,
      orderId: registro.ordenId,
      folio: registro.folio,
      summary: registro.resumen,
      before: registro.antes,
      after: registro.despues,
      occurredAt: registro.fecha,
      prevHash: registro.hashAnterior,
      hash: registro.hash,
    },
  });
  await tx.auditChainHead.update({
    where: { tenantId },
    data: { sequence: registro.secuencia, lastHash: registro.hash },
  });
}
