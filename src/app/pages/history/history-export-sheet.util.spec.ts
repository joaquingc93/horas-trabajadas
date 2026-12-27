import * as XLSX from 'xlsx';

import { buildExportSheet } from './history-export-sheet.util';

describe('buildExportSheet', () => {
  const sheet = buildExportSheet({
    filterSummary: 'Sin límite - Sin límite',
    totalHours: 12.2,
    totalIncome: 244,
    rows: [
      { date: '10/05/26', start: '20:13', end: '22:13', hourlyRate: 20, hours: 2, income: 40 },
      { date: '09/05/26', start: '08:00', end: '18:12', hourlyRate: 20, hours: 10.2, income: 204 },
    ],
  });

  // Round-trip through a real file, so the test sees what a spreadsheet app would open.
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Test');
  const saved = XLSX.read(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }), {
    cellNF: true,
  }).Sheets['Test'];

  it('stores rate, hours and income as numbers', () => {
    expect(['D9', 'E9', 'F9', 'E10', 'F10'].map((cell) => [saved[cell].t, saved[cell].v])).toEqual([
      ['n', 20],
      ['n', 2],
      ['n', 40],
      ['n', 10.2],
      ['n', 204],
    ]);
  });

  it('stores the summary totals as numbers', () => {
    expect([saved['B5'].t, saved['B5'].v]).toEqual(['n', 12.2]);
    expect([saved['B6'].t, saved['B6'].v]).toEqual(['n', 244]);
  });

  it('keeps the visible units through cell formats', () => {
    expect(['B5', 'B6', 'D9', 'E9', 'F9'].map((cell) => saved[cell].w)).toEqual([
      '12.20 hrs',
      '$244.00',
      '$20.00/hr',
      '2.00',
      '$40.00',
    ]);
  });
});
