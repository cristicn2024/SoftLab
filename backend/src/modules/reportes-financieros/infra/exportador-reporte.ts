import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import puppeteer from 'puppeteer';
import type { ReporteFinanciero } from '../dominio/reportes-financieros.types';

const AGRUPACION: Record<ReporteFinanciero['filtros']['granularity'], string> = {
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
  annual: 'Anual',
};

const FORMATO_DINERO = '"$"#,##0.00';

function dinero(valor: number): string {
  return '$' + valor.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapar(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function textoVariacion(reporte: ReporteFinanciero): string {
  const { variacion, ingresos, ordenes } = reporte.resumen;
  // Un periodo sin cobros (por ejemplo, uno futuro) no es una caída del 100%.
  if (ingresos === 0 && ordenes === 0) return 'Sin movimientos en este periodo';
  if (variacion === null) return 'Sin ingresos en el mismo periodo del año anterior';
  const signo = variacion > 0 ? '+' : '';
  return `${signo}${variacion.toFixed(1)}% vs. mismo periodo del año anterior`;
}

/** Exporta la misma información que se ve en pantalla (HU 9.1, CA 2). */
@Injectable()
export class ExportadorReporteFinanciero {
  async excel(reporte: ReporteFinanciero): Promise<Buffer> {
    const libro = new ExcelJS.Workbook();
    libro.creator = 'SoftLab';
    libro.created = new Date(reporte.generadoEn);

    const hoja = libro.addWorksheet('Ingresos');
    hoja.columns = [{ width: 28 }, { width: 14 }, { width: 18 }, { width: 14 }];
    hoja.addRow([`${reporte.laboratorio} · Ventas e ingresos`]).font = { bold: true, size: 14 };
    hoja.addRow(['Sucursal', reporte.filtros.sucursal]);
    hoja.addRow(['Periodo', `${reporte.filtros.from} a ${reporte.filtros.to}`]);
    hoja.addRow(['Método de pago', reporte.filtros.metodo]);
    hoja.addRow([]);

    const resumen: [string, number, boolean][] = [
      ['Ingresos del periodo', reporte.resumen.ingresos, true],
      ['Órdenes', reporte.resumen.ordenes, false],
      ['Ticket promedio', reporte.resumen.ticketPromedio, true],
      ['Saldo por cobrar', reporte.resumen.saldoPorCobrar, true],
      ['Órdenes con saldo', reporte.resumen.ordenesConSaldo, false],
    ];
    for (const [etiqueta, valor, esDinero] of resumen) {
      const fila = hoja.addRow([etiqueta, valor]);
      if (esDinero) fila.getCell(2).numFmt = FORMATO_DINERO;
    }
    hoja.addRow([textoVariacion(reporte)]);
    hoja.addRow([]);

    const encabezado = hoja.addRow(['Método de pago', 'Órdenes', 'Ingresos', '% del total']);
    encabezado.font = { bold: true };
    for (const fila of reporte.metodos) {
      const agregada = hoja.addRow([fila.etiqueta, fila.ordenes, fila.ingresos, fila.porcentaje / 100]);
      agregada.getCell(3).numFmt = FORMATO_DINERO;
      agregada.getCell(4).numFmt = '0.0%';
    }
    const total = hoja.addRow(['Total', reporte.total.ordenes, reporte.total.ingresos, reporte.total.porcentaje / 100]);
    total.font = { bold: true };
    total.getCell(3).numFmt = FORMATO_DINERO;
    total.getCell(4).numFmt = '0.0%';

    const serie = libro.addWorksheet(`Serie ${AGRUPACION[reporte.filtros.granularity].toLowerCase()}`);
    serie.columns = [
      { header: 'Periodo', key: 'periodo', width: 18 },
      { header: 'Inicia', key: 'inicia', width: 14 },
      { header: 'Ingresos', key: 'ingresos', width: 16, style: { numFmt: FORMATO_DINERO } },
    ];
    serie.getRow(1).font = { bold: true };
    for (const punto of reporte.serie) serie.addRow({ periodo: punto.etiqueta, inicia: punto.clave, ingresos: punto.ingresos });

    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  async pdf(reporte: ReporteFinanciero): Promise<Buffer> {
    const navegador = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    try {
      const pagina = await navegador.newPage();
      await pagina.setContent(this.html(reporte), { waitUntil: 'load' });
      const archivo = await pagina.pdf({
        format: 'Letter',
        landscape: true,
        printBackground: true,
        margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' },
      });
      return Buffer.from(archivo);
    } finally {
      await navegador.close();
    }
  }

  html(reporte: ReporteFinanciero): string {
    const maximo = Math.max(1, ...reporte.serie.map((punto) => punto.ingresos));
    const barras = reporte.serie
      .map((punto) => {
        const alto = Math.round((punto.ingresos / maximo) * 100);
        return `<div class="barra"><span class="monto">${escapar(dinero(punto.ingresos))}</span><div class="relleno" style="height:${alto}%"></div><span class="etiqueta">${escapar(punto.etiqueta)}</span></div>`;
      })
      .join('');
    const filas = reporte.metodos
      .map((fila) => `<tr><td>${escapar(fila.etiqueta)}</td><td>${fila.ordenes}</td><td>${escapar(dinero(fila.ingresos))}</td><td>${fila.porcentaje.toFixed(1)}%</td></tr>`)
      .join('');

    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
      body { font-family: Arial, Helvetica, sans-serif; color: #1f2a24; font-size: 11px; }
      h1 { font-size: 20px; margin: 0 0 4px; }
      .sub { color: #5c645f; margin: 0 0 14px; }
      .kpis { display: flex; gap: 10px; margin-bottom: 14px; }
      .kpi { flex: 1; border: 1px solid #d7d1c4; padding: 8px 10px; }
      .kpi b { display: block; font-size: 16px; margin-top: 4px; }
      .grafica { display: flex; align-items: flex-end; gap: 4px; height: 170px; border: 1px solid #d7d1c4; padding: 18px 10px 4px; margin-bottom: 14px; }
      .barra { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; min-width: 0; }
      .relleno { width: 70%; background: #214d3a; min-height: 1px; }
      .monto { font-size: 7px; color: #5c645f; margin-bottom: 2px; white-space: nowrap; }
      .etiqueta { font-size: 8px; margin-top: 3px; white-space: nowrap; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border-bottom: 1px solid #d7d1c4; padding: 6px 8px; text-align: left; }
      th { text-transform: uppercase; font-size: 10px; color: #5c645f; }
      tfoot td { font-weight: bold; }
      .pie { margin-top: 12px; color: #5c645f; font-size: 9px; }
    </style></head><body>
      <h1>Ventas e ingresos</h1>
      <p class="sub">${escapar(reporte.laboratorio)} · ${escapar(reporte.filtros.sucursal)} · ${escapar(reporte.filtros.from)} a ${escapar(reporte.filtros.to)} · Método: ${escapar(reporte.filtros.metodo)} · Vista ${AGRUPACION[reporte.filtros.granularity].toLowerCase()}</p>
      <div class="kpis">
        <div class="kpi">Ingresos del periodo<b>${escapar(dinero(reporte.resumen.ingresos))}</b>${escapar(textoVariacion(reporte))}</div>
        <div class="kpi">Órdenes<b>${reporte.resumen.ordenes}</b></div>
        <div class="kpi">Ticket promedio<b>${escapar(dinero(reporte.resumen.ticketPromedio))}</b></div>
        <div class="kpi">Saldo por cobrar<b>${escapar(dinero(reporte.resumen.saldoPorCobrar))}</b>${reporte.resumen.ordenesConSaldo} órdenes pendientes</div>
      </div>
      <div class="grafica">${barras}</div>
      <table>
        <thead><tr><th>Método de pago</th><th>Órdenes</th><th>Ingresos</th><th>% del total</th></tr></thead>
        <tbody>${filas}</tbody>
        <tfoot><tr><td>Total</td><td>${reporte.total.ordenes}</td><td>${escapar(dinero(reporte.total.ingresos))}</td><td>${reporte.total.porcentaje}%</td></tr></tfoot>
      </table>
      <p class="pie">Generado por SoftLab el ${escapar(new Date(reporte.generadoEn).toLocaleString('es-MX'))}. Los ingresos se cuentan por fecha de pago y no incluyen pagos cancelados.</p>
    </body></html>`;
  }
}
