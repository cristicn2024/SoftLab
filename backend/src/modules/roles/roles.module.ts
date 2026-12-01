import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RolesService } from './dominio/roles.service';
import { RolesPrismaRepository } from './infra/roles-prisma.repository';
import { RolesController } from './roles.controller';
import { ROLES_REPOSITORY } from './roles.tokens';

/**
 * HU 7.1 · Creación de roles 100% personalizados.
 */
@Module({
  imports: [PrismaModule],
  controllers: [RolesController],
  providers: [
    { provide: ROLES_REPOSITORY, useClass: RolesPrismaRepository },
    RolesService,
  ],
})
export class RolesModule {}
