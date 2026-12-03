import type { Prisma } from '@prisma/client';
import { normalizarNombre } from '../../src/modules/roles/dominio/roles.rules';

type Tx = Prisma.TransactionClient;

export interface RolDemo {
  nombre: string;
  sistema?: boolean;
  permisos: string[];
}

// HU 7.1 · Roles con los que arranca cada laboratorio. El login (HU 7.5) toma los permisos de aquí.
export const ROLES_DEMO: RolDemo[] = [
  {
    nombre: 'Administradora',
    sistema: true,
    permisos: [
      'recepcion.pacientes_ordenes',
      'catalogo.estudios_rangos',
      'muestras.tubos_etiquetas_rastreo',
      'resultados.captura',
      'resultados.validacion_firma',
      'administracion.usuarios_roles',
      'reportes.ventas_estadisticas',
    ],
  },
  {
    nombre: 'Recepcionista',
    permisos: [
      'recepcion.pacientes_ordenes',
      'muestras.tubos_etiquetas_rastreo',
    ],
  },
  {
    nombre: 'Químico analista',
    permisos: [
      'catalogo.estudios_rangos',
      'resultados.captura',
      'resultados.validacion_firma',
    ],
  },
  {
    nombre: 'Responsable sanitario',
    permisos: [
      'catalogo.estudios_rangos',
      'resultados.captura',
      'resultados.validacion_firma',
      'reportes.ventas_estadisticas',
    ],
  },
  {
    nombre: 'Cajero',
    permisos: ['recepcion.pacientes_ordenes'],
  },
];

export function rolDemoParaUsuario(rol: string): string {
  if (rol === 'admin') return 'Administradora';
  if (rol === 'receptionist') return 'Recepcionista';
  return 'Químico analista';
}

/**
 * Crea los roles base que le falten al laboratorio (no toca los que ya existen ni sus permisos)
 * y regresa el id de cada uno por nombre. Lo usan las bases que ya tenían datos antes de la HU 7.1.
 */
export async function asegurarRolesBase(tx: Tx, tenantId: number): Promise<Record<string, number>> {
  const ids: Record<string, number> = {};
  for (const def of ROLES_DEMO) {
    const normalizedName = normalizarNombre(def.nombre);
    let rol = await tx.role.findUnique({ where: { tenantId_normalizedName: { tenantId, normalizedName } } });
    if (!rol) {
      rol = await tx.role.create({
        data: {
          tenantId,
          name: def.nombre,
          normalizedName,
          isSystem: def.sistema === true,
          permissions: { create: def.permisos.map(permissionKey => ({ permissionKey })) },
        },
      });
    }
    ids[def.nombre] = rol.id;
  }
  return ids;
}
