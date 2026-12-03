import type { Empleado, Seleccion, Sucursal } from './tipos.ts'

export function seleccionDe(empleado: Empleado): Seleccion {
  return { sucursalIds: [...empleado.sucursalIds], principalId: empleado.principalId }
}

// Igual que el servidor: al quitar la principal, la primera restante ocupa su lugar.
export function alternarSucursal(seleccion: Seleccion, sucursalId: number): Seleccion {
  if (seleccion.sucursalIds.includes(sucursalId)) {
    const sucursalIds = seleccion.sucursalIds.filter((id) => id !== sucursalId)
    let principalId = seleccion.principalId
    if (principalId === sucursalId) principalId = sucursalIds[0] ?? null
    return { sucursalIds, principalId }
  }
  return {
    sucursalIds: [...seleccion.sucursalIds, sucursalId],
    principalId: seleccion.principalId ?? sucursalId,
  }
}

export function hayCambios(empleado: Empleado, seleccion: Seleccion): boolean {
  const antes = [...empleado.sucursalIds].sort((a, b) => a - b).join(',')
  const despues = [...seleccion.sucursalIds].sort((a, b) => a - b).join(',')
  return antes !== despues || empleado.principalId !== seleccion.principalId
}

export function nombreDeSucursal(sucursales: Sucursal[], id: number): string {
  return sucursales.find((s) => s.id === id)?.name ?? `Sucursal ${id}`
}

export function filtrarEmpleados(empleados: Empleado[], texto: string, sucursal: string): Empleado[] {
  const buscado = texto.trim().toLocaleLowerCase('es')
  return empleados.filter((empleado) => {
    if (sucursal === 'sin-acceso' && empleado.sucursalIds.length > 0) return false
    if (sucursal !== 'todas' && sucursal !== 'sin-acceso' && !empleado.sucursalIds.includes(Number(sucursal))) return false
    if (buscado === '') return true
    return (
      empleado.nombre.toLocaleLowerCase('es').includes(buscado) ||
      empleado.correo.toLocaleLowerCase('es').includes(buscado)
    )
  })
}
