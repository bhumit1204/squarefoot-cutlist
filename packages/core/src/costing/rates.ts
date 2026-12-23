import { sheetType } from '../sheets';
import type { EdgeBandLength, HardwareItem, HardwareUse, Paise, Product, Settings } from '../types';
import { sqftHundredths } from './area';

// These return unrounded paise. Callers round once, after adding up.

function find<T extends { id: string }>(items: T[], id: string, what: string): T {
  const item = items.find((i) => i.id === id);
  if (!item) throw new Error(`${what} not found: ${id}`);
  return item;
}

/** For a board or a laminate. */
export function sheetPrice(materialId: string, settings: Settings): Paise {
  const sheet = sheetType(materialId, settings);
  if (!sheet) throw new Error(`Material not found: ${materialId}`);
  return sheet.pricePerSheet;
}

export function edgeBandAmount({ edgeBandId, length }: EdgeBandLength, settings: Settings): number {
  return (length * find(settings.edgeBands, edgeBandId, 'Edge band').pricePerMetre) / 1000;
}

export function hardwareItem(id: string, settings: Settings): HardwareItem {
  return find(settings.hardware, id, 'Hardware');
}

export function hardwareAmount(use: HardwareUse, settings: Settings): number {
  const item = hardwareItem(use.hardwareId, settings);
  if (item.pricedPer === 'piece') return use.quantity * item.price;
  if (use.length === undefined) throw new Error(`${item.name} is priced per metre and needs a length`);
  return (use.quantity * use.length * item.price) / 1000;
}

export function labourAmount(product: Product, settings: Settings): number {
  const { mode, rate } = settings.labour;
  if (mode === 'perUnit') return product.quantity * rate;
  return (product.quantity * sqftHundredths(product.width, product.height) * rate) / 100;
}
