import { SetMetadata } from '@nestjs/common';
export const PERMISO = 'auth:permiso';
// Basta con tener uno de los permisos indicados.
export const Permiso = (...codigos: string[]) => SetMetadata(PERMISO, codigos);

export type RecursoSucursal = { tipo: 'order' | 'payment' | 'cashCut'; parametro: string };
export const RECURSO = 'auth:recurso-sucursal';
export const EnSucursal = (tipo: RecursoSucursal['tipo'], parametro: string) => SetMetadata(RECURSO, { tipo, parametro });
