import { DatoInvalidoError, NoAutorizadoError } from '../../../comun/errores';

export class FiltroAuditoriaInvalidoError extends DatoInvalidoError {
  constructor(mensaje: string) {
    super(mensaje);
  }
}

export class BitacoraSoloAdministradorError extends NoAutorizadoError {
  constructor() {
    super('Solo el administrador de la clínica puede consultar la bitácora de auditoría.');
  }
}
