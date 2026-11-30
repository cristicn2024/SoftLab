import { Module } from '@nestjs/common';
import { AuditoriaController } from './auditoria.controller';
import { AUDITORIA_REPOSITORY } from './auditoria.tokens';
import type { AuditoriaRepository } from './dominio/auditoria.repository';
import { AuditoriaService } from './dominio/auditoria.service';
import { AuditoriaPrismaRepository } from './infra/auditoria-prisma.repository';

function crearServicio(repositorio: AuditoriaRepository) {
  return new AuditoriaService(repositorio);
}

@Module({
  controllers: [AuditoriaController],
  providers: [
    { provide: AUDITORIA_REPOSITORY, useClass: AuditoriaPrismaRepository },
    { provide: AuditoriaService, useFactory: crearServicio, inject: [AUDITORIA_REPOSITORY] },
  ],
})
export class AuditoriaModule {}
