import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';
import { AGRUPACIONES, METODOS_DE_PAGO } from '../dominio/reportes-financieros.types';
import type { Agrupacion, MetodoDePago } from '../dominio/reportes-financieros.types';

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class ConsultaFinancieraDto {
  @ApiPropertyOptional({ example: 1, description: 'Sucursal; si se omite, todas' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'branchId debe ser un entero' })
  @Min(1, { message: 'branchId debe ser positivo' })
  branchId?: number;

  @ApiProperty({ example: '2026-01-01', description: 'Fecha inicial (YYYY-MM-DD)' })
  @Matches(FORMATO_FECHA, { message: 'La fecha inicial debe tener formato YYYY-MM-DD' })
  from!: string;

  @ApiProperty({ example: '2026-11-30', description: 'Fecha final, inclusiva (YYYY-MM-DD)' })
  @Matches(FORMATO_FECHA, { message: 'La fecha final debe tener formato YYYY-MM-DD' })
  to!: string;

  @ApiPropertyOptional({ enum: METODOS_DE_PAGO, description: 'Si se omite, todos' })
  @IsOptional()
  @IsIn(METODOS_DE_PAGO, { message: 'Método de pago inválido' })
  method?: MetodoDePago;

  @ApiProperty({ enum: AGRUPACIONES, example: 'monthly' })
  @IsIn(AGRUPACIONES, { message: 'Agrupación inválida' })
  granularity!: Agrupacion;
}

export class ExportacionFinancieraDto extends ConsultaFinancieraDto {
  @ApiProperty({ enum: ['xlsx', 'pdf'] })
  @IsIn(['xlsx', 'pdf'], { message: 'Formato inválido; usa xlsx o pdf' })
  format!: 'xlsx' | 'pdf';
}
