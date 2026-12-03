import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class IniciarSesionDto {
  @ApiProperty({ example: 'laura.mendez', description: 'Usuario o correo completo' })
  @IsString({ message: 'El usuario debe ser texto' })
  @IsNotEmpty({ message: 'Escribe tu usuario' })
  @MaxLength(150)
  usuario!: string;

  @ApiProperty({ example: 'softlab2026' })
  @IsString({ message: 'La contraseña debe ser texto' })
  @IsNotEmpty({ message: 'Escribe tu contraseña' })
  @MaxLength(200)
  clave!: string;

  @ApiPropertyOptional({ example: 1, description: 'Sucursal en la que se trabajará' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'branchId debe ser un entero' })
  branchId?: number;
}
