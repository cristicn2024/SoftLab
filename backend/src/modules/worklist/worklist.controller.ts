import { EnSucursal, Permiso } from '../../auth/decoradores/permiso.decorator';
import { PERMISO } from '../../auth/permisos';
import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { IdPositivoPipe } from '../../comun/pipes/id-positivo.pipe';
import { actorDeSesion } from '../auditoria/dominio/auditoria.rules';
import { GuardarResultadosDto } from './dto/guardar-resultados.dto';
import { ModificarResultadoDto } from './dto/modificar-resultado.dto';
import { WorklistService } from './dominio/worklist.service';

const ID_ORDEN_INVALIDO = 'El id de la orden no es válido.';
const ID_RESULTADO_INVALIDO = 'El id del resultado no es válido.';

@Permiso(PERMISO.captura, PERMISO.validacion)
@Controller('worklist')
export class WorklistController {
  constructor(private readonly servicio: WorklistService) {}

  @Get()
  listar(@UsuarioActual() sesion: Sesion) {
    return this.servicio.getWorklist(sesion.tenantId, new Date(), sesion.sucursalId);
  }

  @EnSucursal('order', 'orderId')
  @Get('orders/:orderId')
  buscar(
    @UsuarioActual() sesion: Sesion,
    @Param('orderId', new IdPositivoPipe(ID_ORDEN_INVALIDO)) orderId: number,
  ) {
    return this.servicio.getOrder(sesion.tenantId, orderId);
  }

  @EnSucursal('order', 'orderId')
  @Post('orders/:orderId/results')
  @HttpCode(201)
  async guardar(
    @UsuarioActual() sesion: Sesion,
    @Param('orderId', new IdPositivoPipe(ID_ORDEN_INVALIDO)) orderId: number,
    @Body() dto: GuardarResultadosDto,
  ) {
    const saved = await this.servicio.saveOrderResults(
      sesion.tenantId,
      orderId,
      dto.results,
      new Date(),
      sesion.usuarioId ?? null,
      actorDeSesion(sesion),
    );
    return { saved };
  }

  // HU 7.4 CA3: corregir un resultado ya guardado; el cambio queda en la bitácora inviolable.
  @EnSucursal('order', 'orderId')
  @Put('orders/:orderId/results/:resultId')
  modificar(
    @UsuarioActual() sesion: Sesion,
    @Param('orderId', new IdPositivoPipe(ID_ORDEN_INVALIDO)) orderId: number,
    @Param('resultId', new IdPositivoPipe(ID_RESULTADO_INVALIDO)) resultId: number,
    @Body() dto: ModificarResultadoDto,
  ) {
    return this.servicio.updateResult(
      sesion.tenantId,
      orderId,
      resultId,
      { value: dto.value, reason: dto.reason, notification: dto.notification },
      new Date(),
      actorDeSesion(sesion),
    );
  }
}
