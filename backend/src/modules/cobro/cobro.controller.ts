import { EnSucursal, Permiso } from '../../auth/decoradores/permiso.decorator';
import { PERMISO } from '../../auth/permisos';
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { actorDeSesion } from '../auditoria/dominio/auditoria.rules';
import { IdPositivoPipe } from '../../comun/pipes/id-positivo.pipe';
import { CobroService } from './dominio/cobro.service';
import type { Actor } from './dominio/cobro.types';
import { CancelarPagoDto } from './dto/cancelar-pago.dto';
import { RegistrarPagosDto } from './dto/registrar-pagos.dto';

const ID_ORDEN_INVALIDO = 'El id de la orden no es válido.';
const ID_PAGO_INVALIDO = 'El id del pago no es válido.';

function actorDe(sesion: Sesion): Actor {
  return { tenantId: sesion.tenantId, name: sesion.nombre, isAdmin: sesion.rol === 'admin', audit: actorDeSesion(sesion) };
}

@ApiTags('cobro')
@Permiso(PERMISO.recepcion)
@Controller()
export class CobroController {
  constructor(private readonly servicio: CobroService) {}

  // Solo devuelve órdenes de la sucursal activa de la sesión, igual que el resto del cobro.
  @Get('billing/orders')
  listar(@UsuarioActual() sesion: Sesion, @Query('q') q?: unknown) {
    return this.servicio.listBillingOrders(sesion.tenantId, sesion.sucursalId, q);
  }

  @EnSucursal('order', 'id')
  @Get('orders/:id/billing')
  obtener(@UsuarioActual() sesion: Sesion, @Param('id', new IdPositivoPipe(ID_ORDEN_INVALIDO)) id: number) {
    return this.servicio.getBilling(sesion.tenantId, id);
  }

  @EnSucursal('order', 'id')
  @Post('orders/:id/payments')
  @HttpCode(201)
  registrar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_ORDEN_INVALIDO)) id: number,
    @Body() dto: RegistrarPagosDto,
  ) {
    return this.servicio.registerPayments(actorDe(sesion), id, dto);
  }

  @EnSucursal('payment', 'id')
  @Post('payments/:id/cancel')
  @HttpCode(200)
  cancelar(
    @UsuarioActual() sesion: Sesion,
    @Param('id', new IdPositivoPipe(ID_PAGO_INVALIDO)) id: number,
    @Body() dto: CancelarPagoDto,
  ) {
    return this.servicio.cancelPayment(actorDe(sesion), id, dto.reason);
  }
}
