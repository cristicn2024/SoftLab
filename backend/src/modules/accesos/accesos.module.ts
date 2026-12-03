import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AccesosController } from './accesos.controller';

@Module({
  imports: [PrismaModule],
  controllers: [AccesosController],
})
export class AccesosModule {}
