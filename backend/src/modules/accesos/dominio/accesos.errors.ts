import { DatoInvalidoError, NoEncontradoError, ReglaDeNegocioError } from '../../../comun/errores';

export class AsignacionInvalidaError extends DatoInvalidoError {
  constructor(mensaje: string) {
    super(mensaje);
  }
}

export class EmpleadoNoEncontradoError extends NoEncontradoError {
  constructor() {
    super('El empleado no existe en este laboratorio.');
  }
}

export class SucursalAjenaError extends DatoInvalidoError {
  constructor() {
    super('Alguna de las sucursales seleccionadas no pertenece a este laboratorio.');
  }
}

export class SucursalDeSesionRequeridaError extends ReglaDeNegocioError {
  constructor() {
    super('No puedes quitarte la sucursal en la que tienes la sesión abierta.');
  }
}
