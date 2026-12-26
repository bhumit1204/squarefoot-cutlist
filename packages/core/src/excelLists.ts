import { suggestCode } from './catalogue';
import { createProduct } from './createProduct';
import { formatDecimal, parseDecimal } from './decimal';
import { gstinProblem } from './gstin';
import { GST_STATES } from './gstStates';
import { BAND_THICKNESS, PRICE, PRODUCT_PRICE, SHEET_SIZE, SHEET_THICKNESS } from './limits';
import { productProblem } from './order';
import type { CatalogueItem } from './records';
import type { BaseRecord, Customer, EdgeBandType, HardwareItem, HardwareKind, Laminate, MaterialSet, NewRecord, Product, Settings, SheetMaterial } from './types';
import { withWidth } from './wardrobeDoors';

/**
 * Lists from an Excel file: boards, sunmica, edge band, hardware, customers and products. The file is
 * made with today's lists in it, filled in, and read again. Nothing is ever deleted by it, and an
 * empty cell leaves things as they are.
 */

export type Cell = string | number | boolean | Date | null | undefined;
export interface ExcelSheet {
  sheet: string;
  /** The first row has the headings. */
  data: Cell[][];
}
export interface Lists {
  settings: Settings;
  customers: Customer[];
  catalogue: CatalogueItem[];
}
export interface ImportRow {
  sheet: string;
  /** As numbered in Excel. */
  row: number;
  name: string;
  kind: 'new' | 'changed' | 'same' | 'problem';
  /** What is wrong, or what changes. */
  detail: string;
}
export interface ImportPlan {
  rows: ImportRow[];
  /** What was left out altogether, such as a column nobody knows. */
  notes: string[];
  /** null if nothing in it changes. */
  settings: Settings | null;
  /** Only new and changed ones. */
  customers: Customer[];
  catalogue: CatalogueItem[];
}

const MAX_ROWS = 2000;

/** Thrown while reading a row, and shown next to it. */
class RowProblem extends Error {}

const simple = (text: string) => text.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
const isEmpty = (cell: Cell) => cell === null || cell === undefined || (typeof cell === 'string' && !cell.trim());

// Columns

interface Column<T> {
  title: string;
  /** Needed for something new. */
  required?: boolean;
  /** What the cell changes. */
  read: (cell: Cell) => Partial<T>;
  /** For the file that is downloaded. */
  write: (item: T) => string | number | null;
  /** How a change is shown. */
  show: (item: T) => string;
}

const textOf = (cell: Cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell).trim());

function textColumn<T>(title: string, key: keyof T, { required = false, max = 100 } = {}): Column<T> {
  return {
    title, required,
    read: (cell) => {
      const text = textOf(cell);
      if (text.length > max) throw new RowProblem(`${title}: at most ${max} characters`);
      return { [key]: text } as Partial<T>;
    },
    write: (item) => (item[key] as string | undefined) || null,
    show: (item) => ((item[key] as string | undefined) ?? '') || 'empty',
  };
}

function numberColumn<T>(
  title: string, key: keyof T, limits: { decimals?: number; min: number; max: number }, { required = false } = {},
): Column<T> {
  const { decimals = 0, min, max } = limits;
  const heading = title.replace(/ \(.*/, '');
  const unit = title.includes('₹') ? 'price' : 'size';
  return {
    title, required,
    read: (cell) => {
      // Worked out by a formula, a price can have any number of decimals.
      const text = typeof cell === 'number' ? (unit === 'price' ? cell.toFixed(decimals) : String(Number(cell.toFixed(6)))) : textOf(cell).replace(/₹|rs\.?|\/-$|mm$/gi, '');
      const value = parseDecimal(text, decimals);
      if (value === null) throw new RowProblem(`${heading}: “${textOf(cell)}” isn’t ${decimals === 0 ? 'a whole number of mm' : 'a number that can be used'}`);
      if (value < min || value > max) throw new RowProblem(`${heading}: must be from ${formatDecimal(min, decimals)} to ${formatDecimal(max, decimals)}`);
      return { [key]: value } as Partial<T>;
    },
    write: (item) => (item[key] ? (item[key] as number) / 10 ** decimals : null),
    show: (item) => (item[key] ? `${unit === 'price' ? '₹' : ''}${formatDecimal(item[key] as number, decimals)}` : 'empty'),
  };
}

function choiceColumn<T, V>(title: string, key: keyof T, choices: { value: V; label: string; also?: string[] }[], { required = false } = {}): Column<T> {
  const labelOf = (item: T) => choices.find((c) => c.value === item[key])?.label;
  return {
    title, required,
    read: (cell) => {
      const text = simple(textOf(cell));
      const choice = choices.find((c) => [c.label, ...(c.also ?? [])].some((label) => simple(label) === text));
      if (!choice) throw new RowProblem(`${title}: “${textOf(cell)}” isn’t one of ${choices.length > 8 ? 'the choices' : choices.map((c) => c.label).join(', ')}`);
      return { [key]: choice.value } as Partial<T>;
    },
    write: (item) => labelOf(item) ?? null,
    show: (item) => labelOf(item) ?? 'empty',
  };
}

const nameColumn = <T extends { name: string }>() => textColumn<T>('Name', 'name', { required: true });
const colourColumn = <T extends { colour: string }>(title = 'Colour') => textColumn<T>(title, 'colour');
const grainColumn = <T extends { hasGrain: boolean }>(title: string) =>
  choiceColumn<T, boolean>(title, 'hasGrain', [{ value: true, label: 'Yes', also: ['y', 'true'] }, { value: false, label: 'No', also: ['n', 'false'] }], { required: true });
const sheetColumns = <T extends { sheetLength: number; sheetWidth: number; pricePerSheet: number }>(): Column<T>[] => [
  numberColumn<T>('Sheet length (mm)', 'sheetLength', SHEET_SIZE, { required: true }),
  numberColumn<T>('Sheet width (mm)', 'sheetWidth', SHEET_SIZE, { required: true }),
  numberColumn<T>('Price per sheet (₹)', 'pricePerSheet', PRICE),
];

const HARDWARE_KINDS: { value: HardwareKind; label: string }[] = [
  { value: 'hinge', label: 'Hinge' }, { value: 'handle', label: 'Handle' }, { value: 'channel', label: 'Channel' },
  { value: 'rod', label: 'Hanging rod' }, { value: 'sliding', label: 'Sliding door fitting' }, { value: 'other', label: 'Other' },
];
const PRODUCT_KINDS: { value: Product['type']; label: string }[] = [
  { value: 'wardrobe', label: 'Wardrobe' }, { value: 'kitchenBase', label: 'Kitchen base' }, { value: 'tvUnit', label: 'TV unit' }, { value: 'custom', label: 'Custom unit' },
];

/** A product with the few things of it that are in the file. */
interface ProductRow {
  code: string;
  name: string;
  type: Product['type'];
  width: number;
  height: number;
  depth: number;
  fixedPrice: number;
}
const toRow = ({ code, product: { name, type, width, height, depth, fixedPrice = 0 } }: CatalogueItem): ProductRow => ({ code, name, type, width, height, depth, fixedPrice });

const BOARDS: Column<SheetMaterial>[] = [
  nameColumn(), colourColumn(), numberColumn('Thickness (mm)', 'thickness', SHEET_THICKNESS, { required: true }), grainColumn('Grain'), ...sheetColumns<SheetMaterial>(),
];
const SUNMICA: Column<Laminate>[] = [
  nameColumn(), colourColumn(), numberColumn('Thickness (mm)', 'thickness', BAND_THICKNESS, { required: true }), grainColumn('Pattern with a direction'), ...sheetColumns<Laminate>(),
];
const EDGE_BANDS: Column<EdgeBandType>[] = [
  nameColumn(), colourColumn('Colour or finish'), numberColumn('Thickness (mm)', 'thickness', BAND_THICKNESS, { required: true }),
  numberColumn('Price per metre (₹)', 'pricePerMetre', PRICE),
];
const HARDWARE: Column<HardwareItem>[] = [
  nameColumn(), choiceColumn('Type', 'kind', HARDWARE_KINDS, { required: true }),
  choiceColumn('Priced per', 'pricedPer', [{ value: 'piece', label: 'Piece' }, { value: 'metre', label: 'Metre', also: ['meter', 'm'] }], { required: true }),
  numberColumn('Price (₹)', 'price', PRICE),
];
const CUSTOMERS: Column<Customer>[] = [
  nameColumn(), textColumn('Phone', 'phone'), textColumn('Address', 'address', { max: 1000 }),
  choiceColumn('State', 'stateCode', GST_STATES.map(({ code, name }) => ({ value: code, label: name, also: [code, String(Number(code))] }))),
  textColumn('GSTIN', 'gstin', { max: 15 }),
];
const PRODUCTS: Column<ProductRow>[] = [
  textColumn('Code', 'code', { max: 24 }), nameColumn(), choiceColumn('Kind', 'type', PRODUCT_KINDS, { required: true }),
  numberColumn('Width (mm)', 'width', { min: 200, max: 6000 }, { required: true }), numberColumn('Height (mm)', 'height', { min: 100, max: 4000 }, { required: true }),
  numberColumn('Depth (mm)', 'depth', { min: 100, max: 1500 }, { required: true }), numberColumn('Price before GST (₹)', 'fixedPrice', PRODUCT_PRICE),
];

const TITLES = { boards: 'Boards', sunmica: 'Sunmica', edgeBands: 'Edge band', hardware: 'Hardware', customers: 'Customers', products: 'Products' };

/** The file to fill in, with what there is now. */
export function listsToExcel({ settings, customers, catalogue }: Lists): { sheet: string; titles: string[]; rows: (string | number | null)[][] }[] {
  const write = <T>(sheet: string, columns: Column<T>[], items: T[]) =>
    ({ sheet, titles: columns.map((c) => c.title), rows: items.map((item) => columns.map((c) => c.write(item))) });
  return [
    write(TITLES.boards, BOARDS, settings.materials), write(TITLES.sunmica, SUNMICA, settings.laminates), write(TITLES.edgeBands, EDGE_BANDS, settings.edgeBands),
    write(TITLES.hardware, HARDWARE, settings.hardware), write(TITLES.customers, CUSTOMERS, customers), write(TITLES.products, PRODUCTS, catalogue.map(toRow)),
  ];
}

// Reading

interface Rules<T> {
  /** The one that a row is about, if it exists already. */
  find: (values: Partial<T>, items: T[]) => T | undefined;
  /** What two rows can't share. */
  sameWhat: string;
  /** What a new one starts with. */
  start: Partial<T>;
  /** Completes a row, and throws a RowProblem if it can't be used. */
  check: (item: T, old: T | undefined, items: T[]) => T;
}

/** Reads one sheet. Gives the whole list afterwards, and which of them changed. */
function readSheet<T extends object>(
  file: ExcelSheet | undefined, columns: Column<T>[], before: T[], { find, sameWhat, start, check }: Rules<T>, plan: Pick<ImportPlan, 'rows' | 'notes'>,
): { items: T[]; changed: T[] } {
  const items = [...before];
  const changed: T[] = [];
  if (!file) return { items, changed };
  const [headings = [], ...rows] = file.data;
  const places = columns.map((column) => headings.findIndex((h) => !isEmpty(h) && simple(textOf(h)) === simple(column.title)));
  if (rows.every((row) => row.every(isEmpty))) return { items, changed };
  if (places[columns.findIndex((c) => c.title === 'Name')] === -1) {
    plan.notes.push(`“${file.sheet}” was left out, as its first row has no heading “Name”.`);
    return { items, changed };
  }
  const unknown = headings.filter((h, i) => !isEmpty(h) && !places.includes(i)).map((h) => `“${textOf(h)}”`);
  if (unknown.length > 0) plan.notes.push(`Not used in “${file.sheet}”: ${unknown.join(', ')}.`);
  if (rows.length > MAX_ROWS) plan.notes.push(`Only the first ${MAX_ROWS} rows of “${file.sheet}” were read.`);

  /** Which row an item came from, so that two rows can't be about the same one. */
  const rowOf = new Map<T, number>();
  rows.slice(0, MAX_ROWS).forEach((cells, i) => {
    if (cells.every(isEmpty)) return;
    const row = i + 2;
    const nameCell = cells[places[columns.findIndex((c) => c.title === 'Name')]!];
    const tell = (kind: ImportRow['kind'], detail: string) =>
      plan.rows.push({ sheet: file.sheet, row, name: isEmpty(nameCell) ? '' : textOf(nameCell), kind, detail });
    try {
      const values = Object.assign({}, ...columns.map((column, c) => {
        const cell = cells[places[c]!];
        return isEmpty(cell) ? {} : column.read(cell);
      })) as Partial<T>;
      if (isEmpty(nameCell)) throw new RowProblem('There is no name');
      const old = find(values, items);
      if (old && rowOf.has(old)) throw new RowProblem(`Row ${rowOf.get(old)} has the same ${sameWhat}`);
      if (!old) {
        const missing = columns.filter((column, c) => column.required && isEmpty(cells[places[c]!])).map((c) => c.title);
        if (missing.length > 0) throw new RowProblem(`New, so it also needs: ${missing.join(', ')}`);
      }
      const typed = { ...start, ...old, ...values } as T;
      // Not checked again, as it was fine before.
      if (old && columns.every((c) => c.write(old) === c.write(typed))) {
        rowOf.set(old, row);
        return tell('same', '');
      }
      const next = check(typed, old, items);
      const changes = old ? columns.filter((c) => c.write(old) !== c.write(next)).map((c) => `${c.title.replace(/ \(.*/, '')}: ${c.show(old)} → ${c.show(next)}`) : [];
      if (old) items[items.indexOf(old)] = next;
      else items.push(next);
      changed.push(next);
      rowOf.set(next, row);
      tell(old ? 'changed' : 'new', old ? changes.join(', ') : columns.filter((c) => c.title !== 'Name' && c.write(next) !== null).map((c) => `${c.title.replace(/ \(.*/, '')}: ${c.show(next)}`).join(', '));
    } catch (error) {
      if (!(error instanceof RowProblem)) throw error;
      tell('problem', error.message);
    }
  });
  return { items, changed };
}

/**
 * What a file would change, without changing anything.
 * @param materials for new products
 */
export function planImport(file: ExcelSheet[], now: Lists, materials: MaterialSet, newRecord: NewRecord): ImportPlan {
  const plan: Pick<ImportPlan, 'rows' | 'notes'> = { rows: [], notes: [] };
  const sheet = (title: string) => file.find((s) => simple(s.sheet) === simple(title));
  for (const { sheet: name, data } of file) {
    const isKnown = Object.values(TITLES).some((title) => simple(title) === simple(name));
    if (!isKnown && data.some((row) => !row.every(isEmpty))) plan.notes.push(`The sheet “${name}” was left out. Only ${Object.values(TITLES).join(', ')} are read.`);
  }
  const { updatedAt } = newRecord();
  const saved = <T extends BaseRecord>(item: T, old: T | undefined): T => (old ? { ...item, updatedAt } : { ...item, ...newRecord() });

  /** Boards, sunmica and edge band. Only the name and colour are shown in a job, so those tell them apart. */
  const sheets = <T extends BaseRecord & { name: string; colour: string; thickness: number }>(start: Partial<T>): Rules<T> => {
    const isSame = (a: Partial<T>, b: T) => same(a.name ?? '', b.name) && same(a.colour ?? '', b.colour);
    return {
      start: { colour: '', ...start } as Partial<T>,
      sameWhat: 'name and colour. If they differ in thickness, put it in the name',
      find: (values, items) => {
        const exact = items.find((item) => isSame(values, item));
        if (exact || values.colour) return exact;
        // Without a colour, the name is enough if there is only one.
        const named = items.filter((item) => same(values.name ?? '', item.name));
        return named.length === 1 ? named[0] : undefined;
      },
      check: saved,
    };
  };
  const { settings } = now;
  const boards = readSheet(sheet(TITLES.boards), BOARDS, settings.materials, sheets<SheetMaterial>({ pricePerSheet: 0 }), plan);
  const sunmica = readSheet(sheet(TITLES.sunmica), SUNMICA, settings.laminates, sheets<Laminate>({ pricePerSheet: 0 }), plan);
  const edgeBands = readSheet(sheet(TITLES.edgeBands), EDGE_BANDS, settings.edgeBands, sheets<EdgeBandType>({ pricePerMetre: 0 }), plan);
  const hardware = readSheet<HardwareItem>(sheet(TITLES.hardware), HARDWARE, settings.hardware, {
    start: { price: 0 }, sameWhat: 'name',
    find: (values, items) => items.find((item) => same(values.name ?? '', item.name)),
    check: (item, old) => {
      // Products are made with it.
      if (old && old.kind !== item.kind) throw new RowProblem('The type of hardware is changed in Setup, not here');
      if (item.pricedPer === 'metre' && !['rod', 'other'].includes(item.kind)) throw new RowProblem('Only a hanging rod or other hardware can be priced per metre');
      return saved(item, old);
    },
  }, plan);

  const phoneOf = ({ phone = '' }: Partial<Customer>) => phone.replace(/\D/g, '').slice(-10);
  const customers = readSheet<Customer>(sheet(TITLES.customers), CUSTOMERS, now.customers, {
    start: { phone: '', address: '', stateCode: '' }, sameWhat: 'name and phone number',
    find: (values, items) => {
      const named = items.filter((item) => same(values.name ?? '', item.name));
      const phone = phoneOf(values);
      if (phone) {
        return named.find((item) => phoneOf(item) === phone) ?? named.find((item) => !phoneOf(item));
      }
      if (named.length > 1) throw new RowProblem('There are several customers with this name, so the phone number is needed');
      return named[0];
    },
    check: (item, old, items) => {
      const phone = phoneOf(item);
      const isNew = !old || phoneOf(old) !== phone;
      const other = isNew && phone.length === 10 && items.find((c) => c !== old && phoneOf(c) === phone);
      if (other) throw new RowProblem(`${other.name} has this phone number already`);
      const gstin = item.gstin?.toUpperCase();
      const problem = gstin && gstinProblem(gstin, item.stateCode || undefined);
      if (problem) throw new RowProblem(`GSTIN: ${problem}`);
      return saved({ ...item, ...(gstin && { gstin, stateCode: gstin.slice(0, 2) }) }, old);
    },
  }, plan);

  const nextSettings = { ...settings, materials: boards.items, laminates: sunmica.items, edgeBands: edgeBands.items, hardware: hardware.items, updatedAt };
  const products = readSheet<ProductRow>(sheet(TITLES.products), PRODUCTS, now.catalogue.map(toRow), {
    start: { fixedPrice: 0, code: '' }, sameWhat: 'code, or name and size',
    // Without a code, the same product with the same size is meant.
    find: (values, items) => items.find((item) => (values.code ? same(values.code, item.code)
      : same(values.name ?? '', item.name) && (['type', 'width', 'height', 'depth'] as const).every((key) => values[key] === item[key]))),
    check: (row, old, items) => {
      if (old && (['type', 'width', 'height', 'depth'] as const).some((key) => old[key] !== row[key])) {
        throw new RowProblem(`The kind and size of ${old.code} are changed under My company → Products, not here`);
      }
      if (old) return row;
      if (row.type === 'custom') throw new RowProblem('A custom unit is made in a job, and saved from there');
      const code = row.code || suggestCode(row, items.map((i) => i.code));
      if (!/^[A-Za-z0-9./-]+$/.test(code)) throw new RowProblem('A code has only letters, digits, dots, dashes and slashes');
      const problem = productProblem(newProduct(row, nextSettings, materials, newRecord), nextSettings);
      if (problem) throw new RowProblem(problem);
      return { ...row, code };
    },
  }, plan);

  const isSetupChanged = [boards, sunmica, edgeBands, hardware].some((list) => list.changed.length > 0);
  return {
    ...plan,
    settings: isSetupChanged ? nextSettings : null,
    customers: customers.changed,
    catalogue: products.changed.map((row): CatalogueItem => {
      const old = now.catalogue.find((item) => same(item.code, row.code));
      const { fixedPrice: _, ...product } = old?.product ?? newProduct(row, nextSettings, materials, newRecord);
      return {
        ...(old ?? newRecord()), updatedAt, code: old?.code ?? row.code,
        product: { ...product, name: row.name, ...(row.fixedPrice > 0 && { fixedPrice: row.fixedPrice }) } as Product,
      };
    }),
  };
}

function newProduct({ type, name, width, height, depth }: ProductRow, settings: Settings, materials: MaterialSet, newRecord: NewRecord): Product {
  const product = createProduct(type, [], settings, newRecord, { materials });
  return { ...withWidth(product, width), name, height, depth } as Product;
}
