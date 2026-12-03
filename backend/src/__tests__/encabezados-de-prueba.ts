import type { Rol } from '../auth/dominio/sesion';

const ROLES_VALIDOS: Rol[] = ['admin', 'receptionist', 'chemist', 'doctor'];
const ALIAS_DE_ADMIN = ['administrador', 'administradora'];
// HU 7.6: nombres en español que manda el frontend después de iniciar sesión.
const ALIAS: Record<string, Rol> = {
  recepcionista: 'receptionist',
  químico: 'chemist',
  química: 'chemist',
  quimico: 'chemist',
  quimica: 'chemist',
  médico: 'doctor',
  medico: 'doctor',
};

export function leerEncabezado(valor: string | string[] | undefined): string {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  if (!texto) return '';
  try {
    return decodeURIComponent(texto);
  } catch {
    return texto;
  }
}

export function rolDesdeEncabezado(valor: string): Rol | undefined {
  const limpio = valor.trim().toLowerCase();
  if (ALIAS_DE_ADMIN.includes(limpio)) return 'admin';
  if (Object.hasOwn(ALIAS, limpio)) return ALIAS[limpio];
  for (const rol of ROLES_VALIDOS) {
    if (rol === limpio) return rol;
  }
  return undefined;
}
