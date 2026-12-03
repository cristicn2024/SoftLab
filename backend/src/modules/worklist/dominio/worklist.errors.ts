import { DatoInvalidoError, NoEncontradoError, ReglaDeNegocioError } from '../../../comun/errores';

export class OrderNotFoundError extends NoEncontradoError {
  constructor(orderId: number) {
    super(`No existe la orden ${orderId} en este laboratorio o no tiene muestras recibidas.`);
  }
}

export class EmptyCaptureError extends DatoInvalidoError {
  constructor() {
    super('Escribe al menos un resultado.');
  }
}

export class InvalidResultError extends DatoInvalidoError {
  constructor(parameterName: string, reason: string) {
    super(`${parameterName}: ${reason}`);
  }
}

export class CriticalValueError extends DatoInvalidoError {
  constructor(parameterName: string, flag: string) {
    super(
      `${parameterName}: valor crítico (${flag}). Falta registrar a quién se notificó antes de guardarlo (HU 6.2).`,
    );
  }
}

export class ParameterNotPendingError extends ReglaDeNegocioError {
  constructor(parameterId: number) {
    super(`El parámetro ${parameterId} no está pendiente de captura en esta orden.`);
  }
}

export class ResultAlreadyCapturedError extends ReglaDeNegocioError {
  constructor() {
    super('Alguien más ya capturó uno de estos resultados. Actualiza la lista de trabajo.');
  }
}

// HU 7.4 CA3 · Modificación de un resultado ya guardado.
export class ResultNotFoundError extends NoEncontradoError {
  constructor(resultId: number) {
    super(`El resultado ${resultId} no existe en esta orden.`);
  }
}

export class UnchangedResultError extends DatoInvalidoError {
  constructor(parameterName: string) {
    super(`${parameterName}: el valor es igual al guardado, no hay cambio que registrar.`);
  }
}

export class InvalidReasonError extends DatoInvalidoError {
  constructor() {
    super('El motivo del cambio admite máximo 255 caracteres.');
  }
}

export class ResultLockedError extends ReglaDeNegocioError {
  constructor() {
    super('No se pueden cambiar resultados de un informe emitido.');
  }
}

export class ResultChangedError extends ReglaDeNegocioError {
  constructor() {
    super('Alguien más modificó este resultado mientras lo editabas. Recarga la orden.');
  }
}
