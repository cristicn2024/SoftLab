import type { Prisma } from '@prisma/client';

const rolesBase = [
  { code: 'admin', name: 'Administración', permissions: ["ordenes","catalogo","catalogo.editar","cobro","caja","entrega","resultados","referencias","plantillas","usuarios"] },
  { code: 'receptionist', name: 'Recepción', permissions: ["ordenes","cobro","caja","entrega","catalogo"] },
  { code: 'chemist', name: 'Química', permissions: ["resultados","referencias","entrega","catalogo"] },
  { code: 'doctor', name: 'Médico', permissions: ["entrega"] },
];

// Permisos que se agregaron a un rol base después de su creación y deben llegar a bases existentes.
const permisosAgregados = [
  { code: 'admin', permiso: 'usuarios' }, // HU 7.3 · Control de acceso multisucursal
];

export async function crearRolesBase(tx: Prisma.TransactionClient, tenantId: number) {
  await tx.accessRole.createMany({ data: rolesBase.map(rol => ({ ...rol, tenantId })), skipDuplicates: true });
  const roles = await tx.accessRole.findMany({ where: { tenantId } });
  for (const { code, permiso } of permisosAgregados) {
    const rol = roles.find(r => r.code === code);
    if (!rol || !Array.isArray(rol.permissions)) continue;
    const permisos = rol.permissions.filter((p): p is string => typeof p === 'string');
    if (!permisos.includes(permiso)) {
      await tx.accessRole.update({ where: { id: rol.id }, data: { permissions: [...permisos, permiso] } });
    }
  }
  return Object.fromEntries(roles.map(r => [r.code, r.id]));
}
