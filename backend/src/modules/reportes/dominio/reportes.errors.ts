import { DatoInvalidoError, ErrorDeDominio, NoEncontradoError, ReglaDeNegocioError } from '../../../comun/errores';

export class ReleaseOrderNotFoundError extends NoEncontradoError {
  constructor() {
    super('La orden no existe');
  }
}

export class CancelledOrderError extends ReglaDeNegocioError {
  constructor() {
    super('La orden está cancelada');
  }
}

export class IncompleteResultsError extends ReglaDeNegocioError {
  constructor() {
    super('Completa todos los resultados de los estudios y perfiles antes de emitir el informe');
  }
}

export class InvalidChannelError extends DatoInvalidoError {
  constructor() {
    super('Canal de entrega no válido');
  }
}

export class ReportGenerationError extends ErrorDeDominio {
  constructor() {
    super('Error al generar informe PDF');
  }
}

export class ReasonTooLongError extends DatoInvalidoError {
  constructor(maxLength: number) {
    super(`El motivo de la excepción no puede exceder ${maxLength} caracteres`);
  }
}
