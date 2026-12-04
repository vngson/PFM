import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { createSpreadsheet, type ExportColumn } from './spreadsheet';

const columns: ExportColumn[] = [
  { header: 'Ngày', width: 15, kind: 'date' },
  { header: 'Tiền', width: 24, kind: 'money' },
  { header: 'Ghi chú', width: 30 },
  { header: 'Màu', width: 16, kind: 'color' },
];

async function read(content: string) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Uint8Array.from(Buffer.from(content, 'base64')).buffer);
  return workbook.worksheets[0]!;
}

describe('styled spreadsheet export', () => {
  it('round-trips dates, decimals, notes and grouping strings without formulas', async () => {
    const note = '=HYPERLINK("https://example.com")\n' + 'Tên dài tiếng Việt '.repeat(8);
    const rows = [
      { Ngày: '2026-12-03', Tiền: 1234567.89, 'Ghi chú': note, Màu: '#000000' },
      { Ngày: '2026-12-02', Tiền: -100, 'Ghi chú': '00001234', Màu: '#ffffff' },
      { Ngày: '2026-12-01', Tiền: 100, 'Ghi chú': '@test', Màu: 'invalid' },
    ];
    const sheet = await read(await createSpreadsheet('Giao dịch', '3 dòng', columns, rows, ['income', 'expense', 'movement']));
    expect(sheet.getCell('A6').value).toEqual(new Date('2026-12-03T00:00:00Z'));
    expect(sheet.getCell('A6').numFmt).toBe('yyyy-mm-dd');
    expect(sheet.getCell('B6').value).toBe(1234567.89);
    expect(sheet.getCell('B6').numFmt).toBe('#,##0.00');
    expect(sheet.getCell('B7').value).toBe(-100);
    expect(sheet.getCell('B7').numFmt).toBe('#,##0');
    expect(sheet.getCell('C6').value).toBe(note);
    expect(sheet.getCell('C6').type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell('C7').value).toBe('00001234');
    expect(sheet.getCell('C8').value).toBe('@test');
    expect(sheet.getRow(6).height).toBeGreaterThan(24);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 5, showGridLines: false });
    expect(sheet.autoFilter).toBe('A5:D8');
    expect(sheet.getCell('A5').fill).toMatchObject({ fgColor: { argb: 'FF44251F' } });
    expect(sheet.getCell('A6').fill).not.toEqual(sheet.getCell('A7').fill);
    expect(sheet.getCell('A8').border.bottom?.style).toBe('thin');
    expect(sheet.getCell('B6').font.color?.argb).toBe('FF216747');
    expect(sheet.getCell('B7').font.color?.argb).toBe('FF8E3632');
    expect(sheet.getCell('B8').font.color?.argb).toBe('FF44251F');
    expect(sheet.getCell('D6').font.color?.argb).toBe('FFFFFFFF');
    expect(sheet.getCell('D7').font.color?.argb).toBe('FF000000');
    expect(sheet.getCell('D8').value).toBe('invalid');
  });

  it('keeps headers and filter on an empty report', async () => {
    const sheet = await read(await createSpreadsheet('Danh mục', '0 dòng', columns, []));
    expect(sheet.getRow(5).values).toEqual([undefined, 'Ngày', 'Tiền', 'Ghi chú', 'Màu']);
    expect(sheet.rowCount).toBe(5);
    expect(sheet.autoFilter).toBe('A5:D5');
  });
});
