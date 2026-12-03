import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Permiso } from '../../auth/decoradores/permiso.decorator';
import { PERMISO } from '../../auth/permisos';
import type { Sesion } from '../../auth/dominio/sesion';
import { IdPositivoPipe } from '../../comun/pipes/id-positivo.pipe';
import { RolesService } from './dominio/roles.service';
import { GuardarRolDto } from './dto/guardar-rol.dto';

const ID_ROL_INVALIDO = 'ID de rol inválido';

/**
 * HU 7.1 · Roles personalizados y permisos por submódulo.
 */
@ApiTags('roles')
@Controller('roles')
export class RolesController {
  constructor(private readonly servicio: RolesService) {}

  @Permiso(PERMISO.administracion)
  @Get()
  listar(@UsuarioActual() sesion: Sesion) {
    return this.servicio.listar(sesion.tenantId);
  }

  @Permiso(PERMISO.administracion)
  @Get('permissions')
  permisos() {
    return this.servicio.catalogo();
  }

  @Permiso(PERMISO.administracion)
  @Get('audit')
  auditoria(@UsuarioActual() sesion: Sesion) {
    return this.servicio.auditoria(sesion.tenantId);
  }

  // Cualquier sesión puede consultar sus propios permisos.
  @Get('effective')
  permisosEfectivos(@UsuarioActual() sesion: Sesion) {
    if (sesion.usuarioId === undefined) {
      return { role: null, permissions: [] };
    }
    return this.servicio.permisosEfectivos(sesion.tenantId, sesion.usuarioId);
  }

  @Permiso(PERMISO.administracion)
  @Get(':id')
  detalle(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_ROL_INVALIDO)) id: number,
  ) {
    return this.servicio.detalle(sesion.tenantId, id);
  }

  @Permiso(PERMISO.administracion)
  @Post()
  crear(@UsuarioActual() sesion: Sesion, @Body() datos: GuardarRolDto) {
    return this.servicio.crear(sesion.tenantId, sesion.nombre, datos);
  }

  @Permiso(PERMISO.administracion)
  @Put(':id')
  actualizar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_ROL_INVALIDO)) id: number,
    @Body() datos: GuardarRolDto,
  ) {
    return this.servicio.actualizar(sesion.tenantId, id, sesion.nombre, datos);
  }
}
