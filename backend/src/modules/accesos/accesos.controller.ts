import { Body, Controller, Get, Header, Param, Put } from '@nestjs/common';
import { Permiso } from '../../auth/decoradores/permiso.decorator';
import { PERMISO } from '../../auth/permisos';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { IdPositivoPipe } from '../../comun/pipes/id-positivo.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { EmpleadoNoEncontradoError, SucursalAjenaError } from './dominio/accesos.errors';
import { leerSolicitud, planearAsignacion, sucursalesPermitidas, validarSesionPropia } from './dominio/accesos.rules';

const camposEmpleado = {
  id: true,
  fullName: true,
  email: true,
  isActive: true,
  branchId: true,
  assignedRole: { select: { name: true } },
  extraBranches: { select: { branchId: true } },
} as const;

type FilaEmpleado = {
  id: number;
  fullName: string;
  email: string;
  isActive: boolean;
  branchId: number | null;
  assignedRole: { name: string } | null;
  extraBranches: { branchId: number }[];
};

export interface EmpleadoConSucursales {
  id: number;
  nombre: string;
  correo: string;
  rol: string;
  activo: boolean;
  principalId: number | null;
  sucursalIds: number[];
}

// Solo se exponen sucursales del laboratorio de la sesión, aunque existan datos cruzados.
function aEmpleado(fila: FilaEmpleado, propias: Set<number>): EmpleadoConSucursales {
  const principalId = fila.branchId !== null && propias.has(fila.branchId) ? fila.branchId : null;
  const extras = fila.extraBranches.map(e => e.branchId).filter(id => propias.has(id));
  return {
    id: fila.id,
    nombre: fila.fullName,
    correo: fila.email,
    rol: fila.assignedRole?.name ?? 'Sin rol',
    activo: fila.isActive,
    principalId,
    sucursalIds: sucursalesPermitidas({ principalId, extras }),
  };
}

@Permiso(PERMISO.administracion)
@Controller('accesos')
export class AccesosController {
  constructor(private readonly prisma: PrismaService) {}

  private async sucursalesDelLaboratorio(tenantId: number) {
    return this.prisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  @Get('sucursales')
  @Header('Cache-Control', 'no-store')
  async listar(@UsuarioActual() sesion: Sesion) {
    const [sucursales, filas] = await Promise.all([
      this.sucursalesDelLaboratorio(sesion.tenantId),
      this.prisma.user.findMany({ where: { tenantId: sesion.tenantId }, select: camposEmpleado, orderBy: { fullName: 'asc' } }),
    ]);
    const propias = new Set(sucursales.map(s => s.id));
    return { sucursales, empleados: filas.map(f => aEmpleado(f, propias)) };
  }

  @Put('usuarios/:id/sucursales')
  async asignar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe('Identificador de empleado inválido.')) id: number,
    @Body() cuerpo: Record<string, unknown>,
  ): Promise<EmpleadoConSucursales> {
    const { tenantId } = sesion;
    const empleado = await this.prisma.user.findFirst({ where: { id, tenantId }, select: camposEmpleado });
    if (!empleado) throw new EmpleadoNoEncontradoError();

    const solicitud = leerSolicitud(cuerpo);
    const sucursales = await this.sucursalesDelLaboratorio(tenantId);
    const propias = new Set(sucursales.map(s => s.id));
    if (!solicitud.sucursalIds.every(sucursalId => propias.has(sucursalId))) throw new SucursalAjenaError();

    const actual = aEmpleado(empleado, propias);
    const extrasActuales = actual.sucursalIds.filter(sucursalId => sucursalId !== actual.principalId);
    const nueva = planearAsignacion({ principalId: actual.principalId, extras: extrasActuales }, solicitud);
    validarSesionPropia(id, sesion, nueva);

    // Las sesiones abiertas en una sucursal retirada dejan de valer en la siguiente petición (HU 7.5).
    const actualizado = await this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id }, data: { branchId: nueva.principalId } });
      await tx.userBranch.deleteMany({ where: { userId: id } });
      if (nueva.extras.length > 0) {
        await tx.userBranch.createMany({ data: nueva.extras.map(branchId => ({ userId: id, branchId })) });
      }
      return tx.user.findUniqueOrThrow({ where: { id }, select: camposEmpleado });
    });
    return aEmpleado(actualizado, propias);
  }
}
