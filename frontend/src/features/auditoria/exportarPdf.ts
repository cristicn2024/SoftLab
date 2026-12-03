import { COLUMNAS, descripcionDeFiltro, filaDeTabla, nombreDeArchivo } from './bitacora'
import type { FiltroBitacora, RegistroBitacora } from './tipos'

/** Las fuentes estándar del PDF (WinAnsi) no tienen la flecha: se escribe como "->". */
export function paraPdf(texto: string): string {
  return texto.replace(/→/g, '->').replace(/…/g, '...')
}

const GRIS: [number, number, number] = [104, 113, 111]

/** HU 7.4 · Descarga la tabla de la bitácora (con los filtros aplicados) como PDF. */
export async function exportarBitacoraPdf(registros: RegistroBitacora[], filtro: FiltroBitacora, ahora: Date = new Date()): Promise<void> {
  const doc = await crearBitacoraPdf(registros, filtro, ahora)
  doc.save(nombreDeArchivo(ahora))
}

/** Arma el PDF (sin descargarlo). jsPDF se carga solo cuando se exporta. */
export async function crearBitacoraPdf(registros: RegistroBitacora[], filtro: FiltroBitacora, ahora: Date) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const margen = 40

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(29, 36, 37)
  doc.text('Bitácora de auditoría', margen, 52)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...GRIS)
  doc.text('Registro inviolable de las acciones importantes: nadie puede editarlo ni borrarlo.', margen, 70)
  doc.text(paraPdf(descripcionDeFiltro(filtro)), margen, 86)
  const generado = `Generado: ${ahora.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'medium' })}`
  doc.text(generado, ancho - margen, 52, { align: 'right' })

  const filas: string[][] = []
  for (const registro of registros) filas.push(filaDeTabla(registro).map(paraPdf))

  autoTable(doc, {
    startY: 102,
    margin: { left: margen, right: margen, bottom: 40 },
    head: [COLUMNAS],
    body: filas.length > 0 ? filas : [['', '', '', 'No hay acciones registradas con esos filtros.', '']],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 6, textColor: [32, 39, 39], lineColor: [221, 216, 204], lineWidth: 0.5 },
    headStyles: { fillColor: [251, 250, 246], textColor: [101, 109, 105], fontStyle: 'bold' },
    columnStyles: {
      0: { font: 'courier', cellWidth: 118 },
      1: { font: 'courier', cellWidth: 92 },
      2: { cellWidth: 90 },
      3: { cellWidth: 104 },
    },
    didDrawPage: () => {
      doc.setFontSize(8)
      doc.setTextColor(...GRIS)
      doc.text(`${registros.length === 1 ? '1 registro' : `${registros.length} registros`} · SoftLab · Administración`, margen, alto - 20)
      doc.text(`Página ${doc.getNumberOfPages()}`, ancho - margen, alto - 20, { align: 'right' })
    },
  })

  return doc
}
