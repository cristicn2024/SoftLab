// HU 7.4 · Transacción falsa con las tablas que usa registrarAuditoria, para pruebas de repositorios.

export interface AuditoriaEscrita {
  data: Record<string, unknown>;
}

export interface UsuarioFalso {
  id: number;
  fullName: string;
  role: string;
  branchId: number | null;
}

export interface SucursalFalsa {
  id: number;
  name: string;
}

function sql(consulta: unknown): string {
  if (Array.isArray(consulta)) return consulta.join('?');
  return String(consulta);
}

/**
 * Agrega a `tx` lo necesario para escribir la bitácora. Las consultas crudas que no son de la
 * cadena de auditoría se delegan al `$queryRaw` original de la prueba.
 */
export function conAuditoria<T extends Record<string, unknown>>(
  tx: T,
  usuarios: UsuarioFalso[] = [],
  sucursales: SucursalFalsa[] = [],
) {
  const escritas: AuditoriaEscrita[] = [];
  let cabeza = { sequence: 0, last_hash: '0'.repeat(64) };
  const queryRawOriginal = tx.$queryRaw as ((...args: unknown[]) => Promise<unknown>) | undefined;

  const extendida = {
    ...tx,
    $executeRaw: async () => 1,
    $queryRaw: async (...args: unknown[]) => {
      if (sql(args[0]).includes('audit_chain_heads')) return [{ ...cabeza }];
      if (queryRawOriginal) return queryRawOriginal(...args);
      return [];
    },
    user: {
      findFirst: async ({ where }: { where: { id?: number; fullName?: string } }) =>
        usuarios.find((u) => (where.id !== undefined ? u.id === where.id : u.fullName === where.fullName)) ?? null,
    },
    branch: {
      findFirst: async ({ where }: { where: { id: number } }) => sucursales.find((s) => s.id === where.id) ?? null,
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        escritas.push({ data });
        return data;
      },
    },
    auditChainHead: {
      update: async ({ data }: { data: { sequence: number; lastHash: string } }) => {
        cabeza = { sequence: data.sequence, last_hash: data.lastHash };
        return data;
      },
    },
  };
  return { tx: extendida, escritas };
}
