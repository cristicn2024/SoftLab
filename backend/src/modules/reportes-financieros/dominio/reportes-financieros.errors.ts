import { DatoInvalidoError, NoEncontradoError } from '../../../comun/errores';

export class RangoInvalidoError extends DatoInvalidoError {
  constructor() {
    super('La fecha inicial no puede ser posterior a la final');
  }
}

export class FechaInvalidaError extends DatoInvalidoError {
  constructor() {
    super('Fecha inválida; usa el formato YYYY-MM-DD');
  }
}

export class RangoMuyLargoError extends DatoInvalidoError {
  constructor(maximo: string) {
    super(`El rango es demasiado largo para esta vista; elige ${maximo}`);
  }
}

export class LaboratorioNoEncontradoError extends NoEncontradoError {
  constructor() {
    super('Laboratorio no encontrado');
  }
}

export class SucursalNoEncontradaError extends NoEncontradoError {
  constructor() {
    super('Sucursal no encontrada');
  }
}
