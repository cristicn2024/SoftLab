import { Controller, Get, Inject, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Permiso } from '../../auth/decoradores/permiso.decorator';
import { PERMISO } from '../../auth/permisos';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { Sesion } from '../../auth/dominio/sesion';
import { ReportesFinancierosService } from './dominio/reportes-financieros.service';
import type { ConsultaFinanciera } from './dominio/reportes-financieros.types';
import { ConsultaFinancieraDto, ExportacionFinancieraDto } from './dto/consulta-financiera.dto';
import { ExportadorReporteFinanciero } from './infra/exportador-reporte';
import { EXPORTADOR_REPORTE } from './reportes-financieros.tokens';

function aConsulta(sesion: Sesion, dto: ConsultaFinancieraDto): ConsultaFinanciera {
  return {
    tenantId: sesion.tenantId,
    branchId: dto.branchId,
    from: dto.from,
    to: dto.to,
    method: dto.method,
    granularity: dto.granularity,
  };
}

/** HU 9.1 · Reportes financieros y de ventas (Dueño o Administrador). */
@ApiTags('reportes-financieros')
@Permiso(PERMISO.reportes)
@Controller('reports/finance')
export class ReportesFinancierosController {
  constructor(
    private readonly servicio: ReportesFinancierosService,
    @Inject(EXPORTADOR_REPORTE) private readonly exportador: ExportadorReporteFinanciero,
  ) {}

  @Get()
  consultar(@UsuarioActual() sesion: Sesion, @Query() dto: ConsultaFinancieraDto) {
    return this.servicio.generar(aConsulta(sesion, dto), new Date());
  }

  @Get('export')
  async exportar(
    @UsuarioActual() sesion: Sesion,
    @Query() dto: ExportacionFinancieraDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const reporte = await this.servicio.generar(aConsulta(sesion, dto), new Date());
    const nombre = `ingresos-${dto.from}-a-${dto.to}`;
    if (dto.format === 'xlsx') {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${nombre}.xlsx"`);
      return new StreamableFile(await this.exportador.excel(reporte));
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}.pdf"`);
    return new StreamableFile(await this.exportador.pdf(reporte));
  }
}
