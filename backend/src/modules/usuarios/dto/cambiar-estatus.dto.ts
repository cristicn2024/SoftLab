import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class CambiarEstatusDto {
  @ApiProperty({ example: 'Dejó de laborar en el laboratorio', description: 'Motivo; queda en la bitácora' })
  @IsString({ message: 'El motivo debe ser texto' })
  @MaxLength(255, { message: 'El motivo admite hasta 255 caracteres' })
  reason!: string;
}
