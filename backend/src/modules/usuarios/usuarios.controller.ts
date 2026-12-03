import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Permiso } from '../../auth/decoradores/permiso.decorator';
import { PERMISO } from '../../auth/permisos';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { IdPositivoPipe } from '../../comun/pipes/id-positivo.pipe';
import { UsuariosService } from './dominio/usuarios.service';
import { CambiarEstatusDto } from './dto/cambiar-estatus.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';

const ID_USUARIO_INVALIDO = 'ID de usuario inválido';

/** HU 7.6 · Administración de cuentas: solo el administrador. */
@ApiTags('usuarios')
@Permiso(PERMISO.administracion)
@Controller('users')
export class UsuariosController {
  constructor(private readonly servicio: UsuariosService) {}

  @Get()
  listar(@UsuarioActual() sesion: Sesion) {
    return this.servicio.listar(sesion.tenantId);
  }

  /** HU 7.2 · Crea la cuenta y le asigna uno de los roles personalizados. */
  @Post()
  crear(@UsuarioActual() sesion: Sesion, @Body() dto: CrearUsuarioDto) {
    return this.servicio.crear(sesion.tenantId, dto);
  }

  @Get(':id')
  detalle(@UsuarioActual() sesion: Sesion, @Param('id', new IdPositivoPipe(ID_USUARIO_INVALIDO)) id: number) {
    return this.servicio.detalle(sesion.tenantId, id);
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  desactivar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_USUARIO_INVALIDO)) id: number,
    @Body() dto: CambiarEstatusDto,
  ) {
    return this.servicio.desactivar(sesion.tenantId, id, dto.reason, sesion, new Date());
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  reactivar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_USUARIO_INVALIDO)) id: number,
    @Body() dto: CambiarEstatusDto,
  ) {
    return this.servicio.reactivar(sesion.tenantId, id, dto.reason, sesion, new Date());
  }
}
