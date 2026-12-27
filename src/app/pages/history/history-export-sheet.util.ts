import * as XLSX from 'xlsx';

export interface ExportSheetRow {
  date: string;
  start: string;
  end: string;
  hourlyRate: number;
  hours: number;
  income: number;
}

export interface ExportSheetData {
  filterSummary: string;
  totalHours: number;
  totalIncome: number;
  rows: readonly ExportSheetRow[];
}

const CURRENCY_FORMAT = '"$"0.00';
const RATE_FORMAT = '"$"0.00"/hr"';
const HOURS_FORMAT = '0.00';
const TOTAL_HOURS_FORMAT = '0.00" hrs"';

/** Builds the report sheet with real numbers, so totals can be used in spreadsheet formulas. */
export function buildExportSheet(data: ExportSheetData): XLSX.WorkSheet {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Reporte de Jornadas Laborales'],
    [`Filtrado: ${data.filterSummary}`],
    [],
    ['Resumen'],
    ['Total Horas', numberCell(data.totalHours, TOTAL_HOURS_FORMAT)],
    ['Ganancias Totales', numberCell(data.totalIncome, CURRENCY_FORMAT)],
    [],
    ['Fecha', 'Inicio', 'Fin', 'Tarifa', 'Horas', 'Total'],
    ...data.rows.map((row) => [
      row.date,
      row.start,
      row.end,
      numberCell(row.hourlyRate, RATE_FORMAT),
      numberCell(row.hours, HOURS_FORMAT),
      numberCell(row.income, CURRENCY_FORMAT),
    ]),
  ]);

  sheet['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 17 }, { wch: 14 }, { wch: 10 }, { wch: 12 }];
  sheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
  ];
  sheet['!autofilter'] = { ref: 'A8:F8' };

  return sheet;
}

function numberCell(value: number, format: string): XLSX.CellObject {
  return { t: 'n', v: value, z: format };
}
