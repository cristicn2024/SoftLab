import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { leerFiltro } from './dominio/auditoria.rules';
import { AuditoriaService } from './dominio/auditoria.service';

// HU 7.4 · Solo hay rutas de lectura: la bitácora no se puede modificar ni borrar desde la API.
@ApiTags('auditoria')
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly servicio: AuditoriaService) {}

  @Get()
  listar(
    @UsuarioActual() sesion: Sesion,
    @Query('usuario') usuario: unknown,
    @Query('modulo') modulo: unknown,
    @Query('orden') orden: unknown,
    @Query('desde') desde: unknown,
    @Query('hasta') hasta: unknown,
    @Query('pagina') pagina: unknown,
  ) {
    return this.servicio.listar(sesion, leerFiltro({ usuario, modulo, orden, desde, hasta, pagina }));
  }

  @Get('integridad')
  integridad(@UsuarioActual() sesion: Sesion) {
    return this.servicio.verificarIntegridad(sesion);
  }
}
