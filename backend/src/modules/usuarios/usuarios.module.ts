import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CuentaActivaGuard } from './cuenta-activa.guard';
import type { UsuariosRepository } from './dominio/usuarios.repository';
import { UsuariosService } from './dominio/usuarios.service';
import { UsuariosPrismaRepository } from './infra/usuarios-prisma.repository';
import { AutenticacionController, UsuariosController } from './usuarios.controller';
import { USUARIOS_REPOSITORY } from './usuarios.tokens';

function crearServicio(repositorio: UsuariosRepository) {
  return new UsuariosService(repositorio);
}

/**
 * HU 7.6 · Desactivación de usuarios.
 * El guard se registra global para que cualquier ruta del sistema rechace
 * una cuenta desactivada en cuanto se desactiva.
 */
@Module({
  controllers: [UsuariosController, AutenticacionController],
  providers: [
    { provide: USUARIOS_REPOSITORY, useClass: UsuariosPrismaRepository },
    { provide: UsuariosService, useFactory: crearServicio, inject: [USUARIOS_REPOSITORY] },
    { provide: APP_GUARD, useClass: CuentaActivaGuard },
  ],
})
export class UsuariosModule {}
