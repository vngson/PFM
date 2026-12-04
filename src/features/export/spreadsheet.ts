import ExcelJS from 'exceljs';

export type ExportFormat = 'csv' | 'xlsx';
export type RowTone = 'income' | 'expense' | 'movement';
export interface ExportColumn {
  header: string;
  width: number;
  kind?: 'money' | 'date' | 'color';
}

const palette = {
  ink: 'FF44251F', paper: 'FFFFFDF8', cream: 'FFFAF7F0', gold: 'FFC79A45',
  border: 'FFDFD3C2', income: 'FF216747', expense: 'FF8E3632',
};

export async function createSpreadsheet(
  title: string,
  subtitle: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
  tones: RowTone[] = [],
): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Perlora';
  const sheet = workbook.addWorksheet(title, {
    properties: { tabColor: { argb: palette.gold } },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:5' },
  });
  sheet.columns = columns.map(({ width }) => ({ width }));
  sheet.mergeCells(2, 1, 2, columns.length);
  sheet.getCell('A2').value = `Perlora — ${title}`;
  sheet.getCell('A2').font = { name: 'Arial', size: 14, bold: true, color: { argb: palette.ink } };
  sheet.getCell('A2').border = { bottom: { style: 'thin', color: { argb: palette.gold } } };
  sheet.getRow(2).height = 28;
  sheet.mergeCells(3, 1, 3, columns.length);
  sheet.getCell('A3').value = subtitle;
  sheet.getCell('A3').font = { name: 'Arial', size: 10, italic: true, color: { argb: palette.ink } };
  sheet.getRow(3).height = 20;

  const header = sheet.getRow(5);
  header.values = columns.map(({ header }) => header);
  header.height = 30;
  header.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: palette.paper } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.ink } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  rows.forEach((source, index) => {
    const row = sheet.addRow(columns.map(({ header }) => {
      const value = source[header];
      // Assign strings directly: notes and names must never become Excel formulas.
      return value == null ? null : typeof value === 'number' ? value : String(value);
    }));
    let lines = 1;
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const column = columns[columnNumber - 1]!;
      cell.font = { name: 'Arial', size: 10, color: { argb: palette.ink } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index % 2 ? palette.cream : palette.paper } };
      cell.border = { bottom: { style: 'thin', color: { argb: palette.border } } };
      cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 };
      if (column.kind === 'money' && typeof cell.value === 'number') {
        cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.00';
        cell.alignment.horizontal = 'right';
        cell.font = { ...cell.font, bold: true, color: { argb: tones[index] === 'income' ? palette.income : tones[index] === 'expense' ? palette.expense : palette.ink } };
      } else if (column.kind === 'date' && typeof cell.value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cell.value)) {
        cell.value = new Date(`${cell.value}T00:00:00Z`);
        cell.numFmt = 'yyyy-mm-dd';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (column.kind === 'color' && typeof cell.value === 'string' && /^#[\da-f]{6}$/i.test(cell.value)) {
        const hex = cell.value.slice(1);
        const rgb = [0, 2, 4].map((offset) => {
          const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        });
        const light = rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722 > 0.179;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${hex.toUpperCase()}` } };
        cell.font = { ...cell.font, color: { argb: light ? 'FF000000' : 'FFFFFFFF' } };
      }
      const text = String(source[column.header] ?? '');
      lines = Math.max(lines, ...text.split(/\r?\n/).map((line) => Math.ceil(line.length / Math.max(1, column.width - 3))));
    });
    row.height = Math.max(24, lines * 15 + 8);
  });
  sheet.autoFilter = { from: { row: 5, column: 1 }, to: { row: Math.max(5, sheet.rowCount), column: columns.length } };
  return Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64');
}
