import { expect, test } from 'vitest';
import { defaultMaterials, listsToExcel, planImport, type Cell, type ExcelSheet, type Lists } from '../src';
import { sampleCustomers, sampleSettings } from '../src/samples';
import { recordFactory } from './helpers';

const newRecord = recordFactory();
const now: Lists = { settings: sampleSettings, customers: sampleCustomers, catalogue: [] };
const plan = (file: ExcelSheet[], lists = now) => planImport(file, lists, defaultMaterials(lists.settings), newRecord);
const asFile = (lists: Lists): ExcelSheet[] => listsToExcel(lists).map(({ sheet, titles, rows }) => ({ sheet, data: [titles, ...rows] }));
/** One sheet with these headings and rows */
const one = (sheet: string, titles: string[], ...rows: Cell[][]) => plan([{ sheet, data: [titles, ...rows] }]);
const problems = (p: ReturnType<typeof plan>) => p.rows.filter((r) => r.kind === 'problem').map((r) => `${r.row}: ${r.detail}`);
const [board] = sampleSettings.materials;
const [asha] = sampleCustomers;

test('the downloaded file changes nothing when it comes back as it was', () => {
  const p = plan(asFile(now));
  expect(p.rows.length).toBeGreaterThan(10);
  expect(p.rows.filter((r) => r.kind !== 'same')).toEqual([]);
  expect(p).toMatchObject({ settings: null, customers: [], catalogue: [], notes: [] });
});

test('a new price changes only that board, and keeps its id', () => {
  const p = one('boards', ['Colour', 'NAME', 'Price per sheet'], [board!.colour, ` ${board!.name.toUpperCase()} `, '₹ 3,450.50']);
  expect(p.settings!.materials[0]).toMatchObject({ id: board!.id, pricePerSheet: 345050, thickness: board!.thickness, hasGrain: board!.hasGrain });
  expect(p.settings!.materials.slice(1)).toEqual(sampleSettings.materials.slice(1));
  expect(p.rows[0]!.kind).toBe('changed');
  expect(p.rows[0]!.detail).toContain('Price per sheet:');
});

test('something new needs all that it is cut by', () => {
  const titles = ['Name', 'Thickness (mm)', 'Grain', 'Sheet length (mm)', 'Sheet width (mm)', 'Price per sheet (₹)'];
  const p = one('Boards', titles, ['12mm ply', 12, 'yes', 2440, 1220, 1250 / 3], ['16mm MDF', 16, null, 2440], ['25mm ply', 25.5, 'yes', 2440, 1220]);
  expect(p.settings!.materials.at(-1)).toMatchObject({ name: '12mm ply', colour: '', thickness: 12, hasGrain: true, pricePerSheet: 41667 });
  expect(problems(p)).toEqual(['3: New, so it also needs: Grain, Sheet width (mm)', '4: Thickness: “25.5” isn’t a whole number of mm']);
});

test('two rows can’t be about the same board', () => {
  const titles = ['Name', 'Thickness (mm)', 'Grain', 'Sheet length (mm)', 'Sheet width (mm)'];
  const p = one('Boards', titles, ['Commercial ply', 12, 'no', 2440, 1220], ['Commercial ply', 18, 'no', 2440, 1220]);
  expect(problems(p)).toEqual(['3: Row 2 has the same name and colour. If they differ in thickness, put it in the name']);
});

test('hardware keeps its type', () => {
  const hinge = sampleSettings.hardware.find((h) => h.kind === 'hinge')!;
  const p = one('Hardware', ['Name', 'Type', 'Priced per', 'Price (₹)'], [hinge.name, 'Handle', 'Piece', 5], ['Tandem channel', 'Channel', 'metre', 900], ['Profile handle', 'handle', 'piece', 120]);
  expect(problems(p)).toEqual(['2: The type of hardware is changed in Setup, not here', '3: Only a hanging rod or other hardware can be priced per metre']);
  expect(p.settings!.hardware.at(-1)).toMatchObject({ name: 'Profile handle', kind: 'handle', price: 12000 });
});

test('customers are found by name and phone, and none is made twice', () => {
  const titles = ['Name', 'Phone', 'Address', 'State', 'GSTIN'];
  const p = one('Customers', titles,
    [asha!.name, `+91${asha!.phone}`, 'New address', null, null], ['Kavita Rao', 9822012345, null, null, '27aapfu0939f1zv'],
    ['K. Rao', '098220 12345'], ['Bad', null, null, null, '27AAPFU0939F1ZX'], [null, '98'], [], ['Kavita Rao', '98220-12345']);
  expect(p.customers).toHaveLength(2);
  expect(p.customers[0]).toMatchObject({ id: asha!.id, address: 'New address', stateCode: asha!.stateCode });
  expect(p.customers[1]).toMatchObject({ name: 'Kavita Rao', phone: '9822012345', gstin: '27AAPFU0939F1ZV', stateCode: '27' });
  expect(problems(p)).toEqual([
    '4: Kavita Rao has this phone number already', '5: GSTIN: There is a typing mistake in this GSTIN', '6: There is no name', '8: Row 3 has the same name and phone number',
  ]);
});

test('products get a code, and are found again by it or by their size', () => {
  const titles = ['Name', 'Kind', 'Width (mm)', 'Height (mm)', 'Depth (mm)', 'Price before GST (₹)', 'Code'];
  const row = ['Big wardrobe', 'wardrobe', 1800, 2100, 600, 45000];
  const p = one('Products', titles, row, ['Shelf', 'Custom unit', 900, 900, 300], ['Odd', 'TV unit', 50, 450, 400]);
  expect(p.catalogue).toHaveLength(1);
  expect(p.catalogue[0]).toMatchObject({ code: 'WR-1800-2100', product: { name: 'Big wardrobe', width: 1800, quantity: 1, fixedPrice: 4500000 } });
  expect(problems(p)).toEqual(['3: A custom unit is made in a job, and saved from there', '4: Width: must be from 200 to 6000']);

  const later = { ...now, catalogue: p.catalogue };
  const again = plan([{ sheet: 'Products', data: [titles, row] }], later);
  expect(again.rows[0]!.kind).toBe('same');
  const dearer = plan([{ sheet: 'Products', data: [['Code', 'Name', 'Price before GST (₹)'], ['wr-1800-2100', 'Big wardrobe', 50000]] }], later);
  expect(dearer.catalogue).toMatchObject([{ id: p.catalogue[0]!.id, code: 'WR-1800-2100', product: { fixedPrice: 5000000 } }]);
  const other = plan([{ sheet: 'Products', data: [['Code', 'Name', 'Width (mm)'], ['WR-1800-2100', 'Big wardrobe', 1500]] }], later);
  expect(problems(other)[0]).toContain('changed under My company');
});

test('says what was not read', () => {
  const p = plan([{ sheet: 'Sheet1', data: [['a']] }, { sheet: 'Customers', data: [['Who'], ['Asha']] }, { sheet: 'Boards', data: [['Name', 'Shop'], [board!.name, 'X']] }]);
  expect(p.notes).toHaveLength(3);
  expect(p.settings).toBeNull();
});
