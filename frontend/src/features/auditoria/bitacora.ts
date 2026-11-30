import type { CambioBitacora, FiltroBitacora, Integridad, Periodo, RegistroBitacora } from './tipos.ts'

export const FILTRO_INICIAL: FiltroBitacora = { usuario: '', sucursal: '', modulo: '', periodo: 'hoy', orden: '', pagina: 1 }

export const PERIODOS: { valor: Periodo; texto: string }[] = [
  { valor: 'hoy', texto: 'Hoy' },
  { valor: 'semana', texto: 'Últimos 7 días' },
  { valor: 'mes', texto: 'Este mes' },
  { valor: 'todo', texto: 'Todo el historial' },
]

export const TIPOS_DE_ACCION: { valor: string; texto: string }[] = [
  { valor: '', texto: 'Cobros y resultados' },
  { valor: 'cobro', texto: 'Cobros' },
  { valor: 'resultados', texto: 'Resultados' },
]

export const COLUMNAS = ['FECHA Y HORA', 'USUARIO', 'SUCURSAL', 'ACCIÓN', 'DETALLE']

const ROLES: Record<string, string> = {
  admin: 'Administrador',
  receptionist: 'Recepción',
  chemist: 'Químico',
  doctor: 'Médico',
}

const CAMPOS: Record<string, string> = {
  valor: 'Valor',
  bandera: 'Bandera',
  estudio: 'Estudio',
  parametro: 'Parámetro',
  total: 'Total',
  pagado: 'Pagado',
  pagadoOrden: 'Pagado de la orden',
  descuentoPorcentaje: 'Descuento',
  motivoDescuento: 'Motivo del descuento',
  autorizoDescuento: 'Autorizó descuento',
  factura: 'Factura',
  pagosRegistrados: 'Pagos',
  pago: 'Pago',
}

const METODOS: Record<string, string> = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' }

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function etiquetaRol(rol: string | null): string {
  if (rol === null) return 'Sin rol'
  return ROLES[rol] ?? rol
}

export function etiquetaCampo(campo: string): string {
  return CAMPOS[campo] ?? campo
}

function dos(numero: number): string {
  return String(numero).padStart(2, '0')
}

/** "20 oct 2026 12:40:55", en la zona horaria del navegador. */
export function fechaYHora(iso: string): string {
  const f = new Date(iso)
  return `${dos(f.getDate())} ${MESES[f.getMonth()]} ${f.getFullYear()} ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())}`
}

/** Hora exacta con milisegundos, para el detalle al pasar el cursor. */
export function horaExacta(iso: string): string {
  const f = new Date(iso)
  return `${fechaYHora(iso)}.${String(f.getMilliseconds()).padStart(3, '0')}`
}

function textoDeObjeto(valor: Record<string, unknown>): string {
  if (typeof valor.metodo === 'string' && valor.monto !== undefined) {
    let texto = `${METODOS[valor.metodo] ?? valor.metodo} $${String(valor.monto)}`
    if (typeof valor.referencia === 'string' && valor.referencia !== '') texto = `${texto} (ref. ${valor.referencia})`
    if (valor.cancelado === true) texto = `${texto} · cancelado`
    if (typeof valor.motivo === 'string') texto = `${texto}: ${valor.motivo}`
    return texto
  }
  if (typeof valor.rfc === 'string') return valor.rfc
  const partes: string[] = []
  for (const [llave, dato] of Object.entries(valor)) partes.push(`${etiquetaCampo(llave)}: ${textoDeValor(dato)}`)
  return partes.join(' · ')
}

export function textoDeValor(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  if (Array.isArray(valor)) {
    if (valor.length === 0) return '—'
    return valor.map(textoDeValor).join(' · ')
  }
  if (typeof valor === 'object') return textoDeObjeto(valor as Record<string, unknown>)
  return String(valor)
}

export function textoDeCambio(cambio: CambioBitacora): string {
  const campo = etiquetaCampo(cambio.campo)
  const sufijo = cambio.campo === 'descuentoPorcentaje' ? '%' : ''
  if (cambio.antes === null) return `${campo}: ${textoDeValor(cambio.despues)}${sufijo}`
  return `${campo}: ${textoDeValor(cambio.antes)}${sufijo} → ${textoDeValor(cambio.despues)}${sufijo}`
}

function dinero(monto: number): string {
  return `$${monto.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** "efectivo", "efectivo y tarjeta", "efectivo, tarjeta y transferencia". */
function unirConY(palabras: string[]): string {
  if (palabras.length <= 1) return palabras.join('')
  return `${palabras.slice(0, -1).join(', ')} y ${palabras[palabras.length - 1]}`
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
}

function detalleDeResultado(registro: RegistroBitacora, partes: string[]): void {
  const despues = registro.despues ?? {}
  const parametro = String(despues.parametro)
  if (registro.antes === null) {
    partes.push(`${parametro} ${textoDeValor(despues.valor)}`)
    return
  }
  partes.push(`${parametro} ${textoDeValor(registro.antes.valor)} → ${textoDeValor(despues.valor)}`)
  const motivo = /· Motivo: (.+)$/.exec(registro.resumen)
  if (motivo) partes.push(motivo[1])
}

function detalleDeCobro(registro: RegistroBitacora, partes: string[]): boolean {
  const antes = registro.antes ?? {}
  const despues = registro.despues ?? {}

  if (Array.isArray(despues.pagosRegistrados) && despues.pagosRegistrados.length > 0) {
    let total = 0
    const metodos: string[] = []
    for (const pago of despues.pagosRegistrados) {
      if (!esObjeto(pago)) continue
      total += Number(pago.monto) || 0
      const metodo = (METODOS[String(pago.metodo)] ?? String(pago.metodo)).toLowerCase()
      if (!metodos.includes(metodo)) metodos.push(metodo)
    }
    partes.push(dinero(total), unirConY(metodos))
    return true
  }

  if (esObjeto(despues.pago)) {
    const pago = despues.pago
    partes.push(`${METODOS[String(pago.metodo)] ?? String(pago.metodo)} ${dinero(Number(pago.monto) || 0)}`)
    if (typeof pago.motivo === 'string' && pago.motivo !== '') partes.push(pago.motivo)
    return true
  }

  if (despues.descuentoPorcentaje !== undefined && antes.descuentoPorcentaje !== despues.descuentoPorcentaje) {
    partes.push(`Descuento ${textoDeValor(antes.descuentoPorcentaje)}% → ${textoDeValor(despues.descuentoPorcentaje)}%`)
    if (typeof despues.motivoDescuento === 'string' && despues.motivoDescuento !== '') partes.push(despues.motivoDescuento)
    return true
  }
  return false
}

/** Columna DETALLE: "SL-261020-0057 · Colesterol HDL 52 → 50 · Repetición de la prueba". */
export function detalleDe(registro: RegistroBitacora): string {
  const partes: string[] = []
  if (registro.folio !== null) partes.push(registro.folio)
  else if (registro.ordenId !== null) partes.push(`Orden ${registro.ordenId}`)

  if (registro.modulo === 'resultados' && registro.despues !== null && typeof registro.despues.parametro === 'string') {
    detalleDeResultado(registro, partes)
  } else if (!(registro.modulo === 'cobro' && detalleDeCobro(registro, partes))) {
    partes.push(registro.resumen)
  }
  return partes.join(' · ')
}

export function hashCorto(hash: string): string {
  return `${hash.slice(0, 8)}…${hash.slice(-4)}`
}

export type EstadoIntegridad = 'integra' | 'sin-proteccion' | 'alterada'

export function estadoDeIntegridad(integridad: Integridad): EstadoIntegridad {
  if (!integridad.integra) return 'alterada'
  if (!integridad.protegidaEnBaseDeDatos) return 'sin-proteccion'
  return 'integra'
}

export function textoDeIntegridad(integridad: Integridad): string {
  const registros = integridad.totalRegistros === 1 ? '1 registro verificado' : `${integridad.totalRegistros} registros verificados`
  const estado = estadoDeIntegridad(integridad)
  if (estado === 'alterada') return `La bitácora fue alterada. ${integridad.problema?.motivo ?? ''}`.trim()
  if (estado === 'sin-proteccion') {
    return `${registros}, sin alteraciones. Falta la protección de la base de datos: corre npm run db:proteger-bitacora en el backend.`
  }
  return `${registros}, sin alteraciones. La base de datos impide modificar o borrar registros.`
}

function aTexto(fecha: Date): string {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}

/** Fechas (AAAA-MM-DD, hora local) que corresponden a cada periodo. */
export function rangoDePeriodo(periodo: Periodo, hoy: Date): { desde?: string; hasta?: string } {
  if (periodo === 'todo') return {}
  const hasta = aTexto(hoy)
  if (periodo === 'hoy') return { desde: hasta, hasta }
  if (periodo === 'semana') return { desde: aTexto(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 6)), hasta }
  return { desde: aTexto(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta }
}

/** Solo manda los filtros con valor; la página 1 es la de siempre. */
export function parametrosDeFiltro(filtro: FiltroBitacora, hoy: Date = new Date()): Record<string, string> {
  const parametros: Record<string, string> = {}
  if (filtro.usuario !== '') parametros.usuario = filtro.usuario
  if (filtro.sucursal !== '') parametros.sucursal = filtro.sucursal
  if (filtro.modulo !== '') parametros.modulo = filtro.modulo
  if (filtro.orden !== '') parametros.orden = filtro.orden
  const { desde, hasta } = rangoDePeriodo(filtro.periodo, hoy)
  if (desde !== undefined) parametros.desde = desde
  if (hasta !== undefined) parametros.hasta = hasta
  if (filtro.pagina > 1) parametros.pagina = String(filtro.pagina)
  return parametros
}

export function textoDePie(total: number): string {
  const registros = total === 1 ? '1 registro' : `${total} registros`
  return `${registros} · el historial de cuentas desactivadas se conserva intacto.`
}

function textoDeOpcion(opciones: { valor: string; texto: string }[], valor: string): string {
  return opciones.find((opcion) => opcion.valor === valor)?.texto ?? valor
}

/** Describe los filtros aplicados, para el encabezado del PDF. */
export function descripcionDeFiltro(filtro: FiltroBitacora): string {
  const partes = [
    `Usuario: ${filtro.usuario || 'Todos'}`,
    `Sucursal: ${filtro.sucursal || 'Todas'}`,
    `Tipo de acción: ${textoDeOpcion(TIPOS_DE_ACCION, filtro.modulo)}`,
    `Periodo: ${textoDeOpcion(PERIODOS, filtro.periodo)}`,
  ]
  if (filtro.orden !== '') partes.push(`Orden: ${filtro.orden}`)
  return partes.join(' · ')
}

/** Mismas columnas que la tabla de la pantalla. */
export function filaDeTabla(registro: RegistroBitacora): string[] {
  return [fechaYHora(registro.fecha), registro.cuenta, registro.sucursal ?? 'Sin sucursal', registro.accion, detalleDe(registro)]
}

export function nombreDeArchivo(hoy: Date): string {
  return `bitacora-auditoria-${aTexto(hoy)}.pdf`
}
