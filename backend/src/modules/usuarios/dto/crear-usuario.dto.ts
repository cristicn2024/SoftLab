import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow } from 'class-validator';

/**
 * HU 7.2 · Alta de usuario. El dominio valida cada campo para devolver siempre el
 * mismo formato de error; @Allow() solo deja pasar los campos por la lista blanca.
 */
export class CrearUsuarioDto {
  @ApiProperty({ example: 'Mariana Torres Soto' })
  @Allow()
  nombre!: unknown;

  @ApiProperty({ example: 'mariana.torres', description: 'Usuario con el que inicia sesión' })
  @Allow()
  usuario!: unknown;

  @ApiProperty({ example: 'Lab2026Segura' })
  @Allow()
  clave!: unknown;

  @ApiProperty({ example: 6, description: 'Id de un rol creado en la HU 7.1' })
  @Allow()
  roleId!: unknown;

  @ApiPropertyOptional({ example: 1, description: 'Obligatoria salvo que el rol sea de administración' })
  @Allow()
  branchId?: unknown;
}
