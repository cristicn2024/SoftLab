import { DatoInvalidoError, NoAutorizadoError, NoEncontradoError, ReglaDeNegocioError } from '../../../comun/errores';

export class UsuarioNoEncontradoError extends NoEncontradoError {
  constructor() {
    super('Usuario no encontrado');
  }
}

export class MotivoObligatorioError extends DatoInvalidoError {
  constructor() {
    super('El motivo es obligatorio y queda registrado en la bitácora');
  }
}

export class UsuarioYaInactivoError extends ReglaDeNegocioError {
  constructor() {
    super('La cuenta ya está desactivada');
  }
}

export class UsuarioYaActivoError extends ReglaDeNegocioError {
  constructor() {
    super('La cuenta ya está activa');
  }
}

export class NoPuedeDesactivarseASiMismoError extends ReglaDeNegocioError {
  constructor() {
    super('No puedes desactivar tu propia cuenta');
  }
}

export class UltimoAdministradorError extends ReglaDeNegocioError {
  constructor() {
    super('No se puede desactivar al último administrador activo del laboratorio');
  }
}

export class CredencialesInvalidasError extends NoAutorizadoError {
  constructor() {
    super('Usuario o contraseña incorrectos');
  }
}

/** El nombre de la clase viaja como "tipo" en la respuesta; el frontend lo usa para mandar al inicio de sesión. */
export class CuentaDesactivadaError extends NoAutorizadoError {
  constructor() {
    super('Esta cuenta fue desactivada. Si es un error, contacta al administrador del laboratorio.');
  }
}

export class SucursalSinPermisoError extends NoAutorizadoError {
  constructor() {
    super('No tienes permiso para trabajar en esa sucursal');
  }
}

export class SucursalNoEncontradaError extends NoEncontradoError {
  constructor() {
    super('Sucursal no encontrada');
  }
}

export class DatosDeUsuarioInvalidosError extends DatoInvalidoError {}

export class UsuarioYaExisteError extends ReglaDeNegocioError {
  constructor() {
    super('Ya existe una cuenta con ese usuario');
  }
}

export class RolNoEncontradoError extends NoEncontradoError {
  constructor() {
    super('El rol seleccionado no existe');
  }
}
