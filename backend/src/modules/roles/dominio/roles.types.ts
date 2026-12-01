export interface PermisoDeRol {
  permissionKey: string;
}

export interface RolRegistro {
  id: number;
  tenantId: number;
  name: string;
  normalizedName: string;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: PermisoDeRol[];
  _count: { users: number };
}

export interface AuditoriaRol {
  id: number;
  tenantId: number;
  roleId: number | null;
  userName: string;
  action: string;
  before: unknown;
  after: unknown;
  createdAt: Date;
  role?: { id: number; name: string } | null;
}

export interface RolSalida {
  id: number;
  name: string;
  isSystem: boolean;
  userCount: number;
  permissions: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface RolGuardadoSalida extends RolSalida {
  message: string;
  affectedUsers: number;
}

export interface CrearRolDatos {
  tenantId: number;
  name: string;
  normalizedName: string;
  permissions: string[];
  userName: string;
}

export interface ActualizarRolDatos {
  tenantId: number;
  id: number;
  name: string;
  normalizedName: string;
  permissions: string[];
  userName: string;
}
