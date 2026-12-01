import { api } from './api';
import { SESION } from '../compartido/sesion';

export interface SubmoduloPermiso {
  key: string;
  label: string;
  description: string;
}

export interface ModuloPermisos {
  module: string;
  submodules: SubmoduloPermiso[];
}

export interface Rol {
  id: number;
  name: string;
  isSystem: boolean;
  userCount: number;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RolGuardado extends Rol {
  message: string;
  affectedUsers: number;
}

export interface AuditoriaRol {
  id: number;
  userName: string;
  action: string;
  before: { name?: string; permissions?: string[] } | null;
  after: { name?: string; permissions?: string[] } | null;
  createdAt: string;
  role: { id: number; name: string } | null;
}

export interface GuardarRolPayload {
  name: string;
  permissions: string[];
}

const cabeceras = {
  'x-user-name': encodeURIComponent(SESION.usuario),
  'x-user-role': encodeURIComponent(SESION.rol),
};

export async function listarRoles(): Promise<Rol[]> {
  return (await api.get<Rol[]>('/roles', { headers: cabeceras })).data;
}

export async function listarPermisos(): Promise<ModuloPermisos[]> {
  return (await api.get<ModuloPermisos[]>('/roles/permissions', { headers: cabeceras })).data;
}

export async function listarAuditoria(): Promise<AuditoriaRol[]> {
  return (await api.get<AuditoriaRol[]>('/roles/audit', { headers: cabeceras })).data;
}

export async function crearRol(payload: GuardarRolPayload): Promise<RolGuardado> {
  return (await api.post<RolGuardado>('/roles', payload, { headers: cabeceras })).data;
}

export async function actualizarRol(id: number, payload: GuardarRolPayload): Promise<RolGuardado> {
  return (await api.put<RolGuardado>(`/roles/${id}`, payload, { headers: cabeceras })).data;
}
