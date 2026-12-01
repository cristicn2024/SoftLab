import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Roles } from '../../auth/decoradores/roles.decorator';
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
@Roles('admin')
export class RolesController {
  constructor(private readonly servicio: RolesService) {}

  @Get()
  listar(@UsuarioActual() sesion: Sesion) {
    return this.servicio.listar(sesion.tenantId);
  }

  @Get('permissions')
  permisos() {
    return this.servicio.catalogo();
  }

  @Get('audit')
  auditoria(@UsuarioActual() sesion: Sesion) {
    return this.servicio.auditoria(sesion.tenantId);
  }

  @Get('effective')
  @Roles()
  permisosEfectivos(@UsuarioActual() sesion: Sesion) {
    if (sesion.usuarioId === undefined) {
      return { role: null, permissions: [] };
    }
    return this.servicio.permisosEfectivos(sesion.tenantId, sesion.usuarioId);
  }

  @Get(':id')
  detalle(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_ROL_INVALIDO)) id: number,
  ) {
    return this.servicio.detalle(sesion.tenantId, id);
  }

  @Post()
  crear(@UsuarioActual() sesion: Sesion, @Body() datos: GuardarRolDto) {
    return this.servicio.crear(sesion.tenantId, sesion.nombre, datos);
  }

  @Put(':id')
  actualizar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_ROL_INVALIDO)) id: number,
    @Body() datos: GuardarRolDto,
  ) {
    return this.servicio.actualizar(sesion.tenantId, id, sesion.nombre, datos);
  }
}
