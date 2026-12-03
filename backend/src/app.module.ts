import { ReferenciasModule } from './modules/referencias/referencias.module';
import { AuditoriaModule } from './modules/auditoria/auditoria.module';
import { CatalogoModule } from './modules/catalogo/catalogo.module';
import { ExternosModule } from './modules/externos/externos.module';
import { AuthModule } from './auth/auth.module';
import { AccesosModule } from './modules/accesos/accesos.module';
import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';
import { CorteCajaModule } from './modules/corte-caja/corte-caja.module';
import { CobroModule } from './modules/cobro/cobro.module';
import { PlantillasModule } from './modules/plantillas/plantillas.module';
import { OrdenesModule } from './modules/ordenes/ordenes.module';
import { ReportesModule } from './modules/reportes/reportes.module';
import { RolesModule } from './modules/roles/roles.module';
import { WorklistModule } from './modules/worklist/worklist.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportesFinancierosModule } from './modules/reportes-financieros/reportes-financieros.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';

@Module({
  imports: [AuthModule, AccesosModule, ReferenciasModule, AuditoriaModule, CatalogoModule, ExternosModule, PrismaModule, HealthModule, WorklistModule, CobroModule, PlantillasModule, ReportesModule, OrdenesModule, CorteCajaModule, RolesModule, UsuariosModule, ReportesFinancierosModule],
})
export class AppModule {}

