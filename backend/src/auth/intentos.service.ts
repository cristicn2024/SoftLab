import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { enteroEntorno } from './config';

@Injectable()
export class IntentosService {
  private readonly limite = enteroEntorno('LOGIN_MAX_INTENTOS', 5, 1000);
  // Todo el laboratorio suele salir a internet con la misma IP: si la IP tuviera el mismo
  // límite que una cuenta, 5 errores de cualquier persona bloquearían a todos.
  private readonly limiteIp = enteroEntorno('LOGIN_MAX_INTENTOS_IP', 50, 100000);
  private readonly ventana = enteroEntorno('LOGIN_BLOQUEO_MINUTOS', 15, 1440) * 60000;

  private proximaLimpieza = 0;

  constructor(private readonly prisma: PrismaService) {}

  async reservar(correo: string, ip: string) {
    const ahora = Date.now();
    if (ahora >= this.proximaLimpieza) {
      this.proximaLimpieza = ahora + this.ventana;
      const caducadas = { expiresAt: { lte: new Date(ahora) } };
      await this.prisma.loginAttempt.deleteMany({ where: caducadas });
      await this.prisma.authSession.deleteMany({ where: caducadas });
    }
    const inicio = Math.floor(ahora / this.ventana) * this.ventana;
    const expiresAt = new Date(inicio + this.ventana);
    const clave = (tipo: string) => createHash('sha256').update(inicio + ':' + tipo).digest('hex');
    const limites = new Map([[clave('usuario:' + correo), this.limite], [clave('ip:' + ip), Math.max(this.limiteIp, this.limite)]]);
    const claves = [...limites.keys()];
    // Reservar antes de verificar el hash limita también los intentos concurrentes.
    return this.prisma.$transaction(async tx => {
      for (const key of claves) {
        await tx.$executeRaw`INSERT INTO login_attempts (\`key\`, count, expires_at)
          VALUES (${key}, 0, ${expiresAt}) ON DUPLICATE KEY UPDATE count = count`;
      }
      const filas = await tx.loginAttempt.findMany({ where: { key: { in: claves } } });
      if (filas.some(fila => fila.count >= (limites.get(fila.key) ?? this.limite))) return null;
      await tx.loginAttempt.updateMany({ where: { key: { in: claves } }, data: { count: { increment: 1 } } });
      return claves;
    });
  }

  async liberar(claves: string[]) {
    await this.prisma.loginAttempt.updateMany({ where: { key: { in: claves }, count: { gt: 0 } }, data: { count: { decrement: 1 } } });
  }
}
