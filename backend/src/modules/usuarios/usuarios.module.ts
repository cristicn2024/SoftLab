import { Module } from '@nestjs/common';
import type { UsuariosRepository } from './dominio/usuarios.repository';
import { UsuariosService } from './dominio/usuarios.service';
import { UsuariosPrismaRepository } from './infra/usuarios-prisma.repository';
import { UsuariosController } from './usuarios.controller';
import { USUARIOS_REPOSITORY } from './usuarios.tokens';

function crearServicio(repositorio: UsuariosRepository) {
  return new UsuariosService(repositorio);
}

/**
 * HU 7.6 · Desactivación de usuarios.
 * El bloqueo inmediato lo hace el SesionGuard de la HU 7.5: en cada petición revisa
 * users.is_active, así que una cuenta desactivada pierde sus sesiones abiertas al instante.
 */
@Module({
  controllers: [UsuariosController],
  providers: [
    { provide: USUARIOS_REPOSITORY, useClass: UsuariosPrismaRepository },
    { provide: UsuariosService, useFactory: crearServicio, inject: [USUARIOS_REPOSITORY] },
  ],
})
export class UsuariosModule {}
