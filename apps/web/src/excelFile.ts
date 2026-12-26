import { listsToExcel, type ExcelSheet, type Lists } from '@squarefoot/core';

/**
 * Reading and writing Excel files. The libraries are loaded when they are needed. These versions of
 * them work without workers, as the security rules of the live app don't allow those.
 */

const WIDTH = { narrow: 18, wide: 34 };

export async function makeExcelFile(lists: Lists): Promise<Blob> {
  const { default: write } = await import('write-excel-file/universal-single-thread');
  return write(listsToExcel(lists).map(({ sheet, titles, rows }) => ({
    sheet, stickyRowsCount: 1,
    columns: titles.map((title) => ({ width: ['Name', 'Address', 'State'].includes(title) ? WIDTH.wide : WIDTH.narrow })),
    data: [
      titles.map((value) => ({ value, fontWeight: 'bold' as const })),
      // As text, so that Excel never takes a name for a formula, and keeps the 0 of a phone number.
      ...rows.map((row) => row.map((value) => (value === null ? null : typeof value === 'number' ? { value, type: Number } : { value, type: String, format: '@' }))),
    ],
  }))).toBlob();
}

/** @throws an Error with a message for the user */
export async function readExcelFile(file: File): Promise<ExcelSheet[]> {
  if (/\.xls$/i.test(file.name)) throw new Error('This is an old kind of Excel file. In Excel, choose Save as, then “Excel Workbook (.xlsx)”');
  const { default: read } = await import('read-excel-file/universal-single-thread');
  try {
    return (await read(await file.arrayBuffer())) as ExcelSheet[];
  } catch {
    throw new Error('This file can’t be read. It has to be an Excel file that ends in .xlsx, without a password');
  }
}

export function saveFile(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
