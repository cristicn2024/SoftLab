import { BadRequestException, ForbiddenException, CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ES_PUBLICO } from '../auth/decoradores/publico.decorator';
import { PERMISO as PERMISO_REQUERIDO } from '../auth/decoradores/permiso.decorator';
import { PERMISO } from '../auth/permisos';
import type { Sesion } from '../auth/dominio/sesion';
import { leerEncabezado, rolDesdeEncabezado } from './encabezados-de-prueba';

type Encabezados = Record<string, string | string[] | undefined>;

@Injectable()
export class SesionDePruebaGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    const esPublico = this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (esPublico) return true;

    const req = contexto.switchToHttp().getRequest<{ headers: Encabezados; user?: Sesion }>();
    const tenantId = Number(leerEncabezado(req.headers['x-tenant-id']));
    if (!Number.isInteger(tenantId) || tenantId <= 0) {
      throw new BadRequestException('Falta el encabezado x-tenant-id con el id del laboratorio.');
    }

    const usuarioId = Number(leerEncabezado(req.headers['x-user-id']));

    req.user = {
      tenantId,
      nombre: leerEncabezado(req.headers['x-user-name']) || 'Usuario sin nombre',
      rol: rolDesdeEncabezado(leerEncabezado(req.headers['x-user-role'])),
    };
    if (Number.isSafeInteger(usuarioId) && usuarioId > 0) req.user.usuarioId = usuarioId;
    const sucursalId = Number(leerEncabezado(req.headers['x-branch-id']));
    if (Number.isSafeInteger(sucursalId) && sucursalId > 0) req.user.sucursalId = sucursalId;
    // Imita los roles base: administración y reportes solo admin; catálogo y rangos admin o químico.
    const permisos = this.reflector.getAllAndOverride<string[]>(PERMISO_REQUERIDO, [contexto.getHandler(), contexto.getClass()]) ?? [];
    const rol = req.user.rol ?? '';
    if (permisos.includes(PERMISO.administracion) && rol !== 'admin') throw new ForbiddenException('Esta operación requiere el rol: admin');
    if (permisos.includes(PERMISO.reportes) && rol !== 'admin') throw new ForbiddenException('Esta operación requiere el rol: admin');
    if (permisos.includes(PERMISO.catalogo) && !['admin', 'chemist'].includes(rol)) throw new ForbiddenException();
    return true;
  }
}

import { configurarApp as configurarProduccion } from '../configurar-app';
import type { NestExpressApplication } from '@nestjs/platform-express';

// Los escenarios de módulos anteriores inyectan su actor sin una base de autenticación.
export function configurarApp(app: NestExpressApplication) {
  configurarProduccion(app);
  app.useGlobalGuards(new SesionDePruebaGuard(app.get(Reflector)));
}
