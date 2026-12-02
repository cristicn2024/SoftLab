import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ES_PUBLICO } from '../../auth/decoradores/publico.decorator';
import { leerEncabezado } from '../../auth/encabezados';
import { UsuariosService } from './dominio/usuarios.service';

type Encabezados = Record<string, string | string[] | undefined>;

/**
 * HU 7.6 · Bloqueo inmediato.
 * Si la petición trae x-user-id de una cuenta desactivada, se rechaza aunque
 * la sesión se hubiera abierto antes de desactivarla.
 */
@Injectable()
export class CuentaActivaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly servicio: UsuariosService,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const esPublico = this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (esPublico) return true;

    const { headers } = contexto.switchToHttp().getRequest<{ headers: Encabezados }>();
    const tenantId = Number(leerEncabezado(headers['x-tenant-id']));
    const usuarioId = Number(leerEncabezado(headers['x-user-id']));
    if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return true;
    if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) return true;

    await this.servicio.revisarSesion(tenantId, usuarioId);
    return true;
  }
}
