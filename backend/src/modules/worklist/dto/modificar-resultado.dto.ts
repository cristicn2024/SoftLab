import { IsOptional, IsString, MaxLength, Validate, ValidatorConstraint, type ValidatorConstraintInterface } from 'class-validator';
import type { CriticalNotificationInput } from '../dominio/worklist.types';
import { esNotificacionValida } from './guardar-resultados.dto';

@ValidatorConstraint({ name: 'notificacionCritica', async: false })
export class NotificacionCriticaConstraint implements ValidatorConstraintInterface {
  validate(valor: unknown): boolean {
    return esNotificacionValida(valor);
  }

  defaultMessage(): string {
    return 'La notificación del valor crítico necesita recipient, recipientName y contactMethod.';
  }
}

/** HU 7.4 CA3 · Corrección de un resultado ya guardado. */
export class ModificarResultadoDto {
  @IsString({ message: 'Manda el nuevo resultado en "value" (texto).' })
  value: string;

  @IsOptional()
  @IsString({ message: 'El motivo debe ser texto.' })
  @MaxLength(255, { message: 'El motivo del cambio admite máximo 255 caracteres.' })
  reason?: string;

  @IsOptional()
  @Validate(NotificacionCriticaConstraint)
  notification?: CriticalNotificationInput;
}
