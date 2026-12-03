export interface Sucursal {
  id: number
  name: string
}

export interface Empleado {
  id: number
  nombre: string
  correo: string
  rol: string
  activo: boolean
  principalId: number | null
  sucursalIds: number[]
}

export interface ListaAccesos {
  sucursales: Sucursal[]
  empleados: Empleado[]
}

export interface Seleccion {
  sucursalIds: number[]
  principalId: number | null
}
