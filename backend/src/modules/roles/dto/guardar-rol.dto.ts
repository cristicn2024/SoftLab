import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsString, MaxLength, MinLength } from 'class-validator';

export class GuardarRolDto {
  @ApiProperty({ example: 'Químico Analista', maxLength: 60, description: 'Nombre libre del rol' })
  @IsString({ message: 'El nombre del rol es obligatorio' })
  @MinLength(2, { message: 'El nombre del rol debe tener entre 2 y 60 caracteres' })
  @MaxLength(60, { message: 'El nombre del rol debe tener entre 2 y 60 caracteres' })
  name!: string;

  @ApiProperty({
    example: ['recepcion.pacientes_ordenes', 'resultados.captura'],
    type: [String],
    description: 'Claves de los submódulos permitidos',
  })
  @IsArray({ message: 'Selecciona al menos un permiso' })
  @ArrayNotEmpty({ message: 'Selecciona al menos un permiso' })
  @IsString({ each: true, message: 'Uno o más permisos no son válidos' })
  permissions!: string[];
}
