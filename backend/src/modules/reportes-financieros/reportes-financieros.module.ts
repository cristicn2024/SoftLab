import { Module } from '@nestjs/common';
import type { ReportesFinancierosRepository } from './dominio/reportes-financieros.repository';
import { ReportesFinancierosService } from './dominio/reportes-financieros.service';
import { ExportadorReporteFinanciero } from './infra/exportador-reporte';
import { ReportesFinancierosPrismaRepository } from './infra/reportes-financieros-prisma.repository';
import { ReportesFinancierosController } from './reportes-financieros.controller';
import { EXPORTADOR_REPORTE, REPORTES_FINANCIEROS_REPOSITORY } from './reportes-financieros.tokens';

function crearServicio(repositorio: ReportesFinancierosRepository) {
  return new ReportesFinancierosService(repositorio);
}

/** HU 9.1 · Reportes financieros y de ventas. */
@Module({
  controllers: [ReportesFinancierosController],
  providers: [
    { provide: REPORTES_FINANCIEROS_REPOSITORY, useClass: ReportesFinancierosPrismaRepository },
    { provide: ReportesFinancierosService, useFactory: crearServicio, inject: [REPORTES_FINANCIEROS_REPOSITORY] },
    { provide: EXPORTADOR_REPORTE, useClass: ExportadorReporteFinanciero },
  ],
})
export class ReportesFinancierosModule {}
