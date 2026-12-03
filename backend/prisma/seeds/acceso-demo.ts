import type { Prisma } from '@prisma/client';
import { hashClave } from '../../src/auth/claves';
import { normalizarNombre } from '../../src/modules/roles/dominio/roles.rules';

export const CLAVE_DEMO = 'softlab2026';

const COORDINACION = 'Coordinación de resultados';

export async function crearCuentasDeAcceso(tx: Prisma.TransactionClient, tenantId: number,
  central: number, norte: number, rolQuimica: number) {
  const normalizedName = normalizarNombre(COORDINACION);
  const coordinacion = await tx.role.upsert({
    where: { tenantId_normalizedName: { tenantId, normalizedName } }, update: {},
    create: {
      tenantId, name: COORDINACION, normalizedName,
      permissions: { create: [{ permissionKey: 'resultados.captura' }, { permissionKey: 'resultados.validacion_firma' }] },
    },
  });
  const base = { tenantId, role: 'chemist' as const };
  const cuentas = [
    { ...base, fullName: 'Coordinación Demo', email: 'coordinacion@santalucia.demo', roleId: coordinacion.id, branchId: central },
    { ...base, fullName: 'Cuenta inactiva', email: 'inactivo@santalucia.demo', roleId: rolQuimica, branchId: central, isActive: false },
    { ...base, fullName: 'Sin sucursal', email: 'sin.sucursal@santalucia.demo', roleId: rolQuimica, branchId: null },
  ];
  for (const cuenta of cuentas) {
    if (await tx.user.findUnique({ where: { email: cuenta.email } })) continue;
    const nuevo = await tx.user.create({ data: { ...cuenta, passwordHash: await hashClave(CLAVE_DEMO) } });
    if (cuenta.roleId === coordinacion.id) {
      await tx.userBranch.create({ data: { userId: nuevo.id, branchId: norte } });
    }
  }
}
