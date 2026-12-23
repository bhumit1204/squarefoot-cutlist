import { cutSize } from './cutSize';
import { productProblem } from './order';
import { buildPanels } from './products/build';
import type { NewRecord, PanelEdit, Product, Settings } from './types';

const BACK = 'back';
const MAX_PIECES = 6;

/** Only these decide how the back is cut up. Its material, sunmica and so on can be changed freely. */
const SIZE_KEYS = ['name', 'length', 'width', 'quantity'] as const satisfies (keyof PanelEdit)[];

function sizeOf(edit: PanelEdit | undefined): PanelEdit {
  return Object.fromEntries(SIZE_KEYS.flatMap((key) => (edit?.[key] === undefined ? [] : [[key, edit[key]]])));
}

/** The product with other sizes for its back, or without any. */
function withBackSize(product: Product, size: PanelEdit): Product {
  const { [BACK]: before, ...others } = product.panelEdits ?? {};
  const rest = Object.fromEntries(Object.entries(before ?? {}).filter(([key]) => !(SIZE_KEYS as string[]).includes(key)));
  const edit = { ...rest, ...size };
  return { ...product, panelEdits: Object.keys(edit).length > 0 ? { ...others, [BACK]: edit } : others };
}

/**
 * The edit that cuts the back into equal pieces, for a back too big for one sheet.
 * undefined if it fits in one piece, or if no number of pieces helps.
 */
function splitEdit(product: Product, settings: Settings): PanelEdit | undefined {
  if (product.panelEdits?.[BACK]?.removed) return undefined;
  const plain = withBackSize(product, {});
  if (productProblem(plain, settings)) return undefined;
  const noRecord: NewRecord = () => ({ id: '', createdAt: '', updatedAt: '' });
  const back = buildPanels(plain, settings, noRecord).find((p) => p.partKey === BACK)!;
  const material = settings.materials.find((m) => m.id === back.materialId);
  if (!material) return undefined;
  const sheetLength = material.sheetLength - 2 * settings.rules.edgeTrim;
  const sheetWidth = material.sheetWidth - 2 * settings.rules.edgeTrim;

  const fits = (length: number, width: number): boolean => {
    const cut = cutSize({ ...back, length, width }, settings.edgeBands, settings.rules);
    return (
      (cut.length <= sheetLength && cut.width <= sheetWidth) ||
      (back.grain === 'none' && cut.width <= sheetLength && cut.length <= sheetWidth)
    );
  };
  if (fits(back.length, back.width)) return undefined;
  for (let pieces = 2; pieces <= MAX_PIECES; pieces++) {
    const split = { name: `${back.name} (${pieces} pieces)`, quantity: pieces * back.quantity };
    const width = Math.floor(back.width / pieces);
    if (fits(back.length, width)) return { ...split, width };
    const length = Math.floor(back.length / pieces);
    if (fits(length, back.width)) return { ...split, length };
  }
  return undefined;
}

const sameEdit = (a: PanelEdit, b: PanelEdit) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof PanelEdit>;
  return [...keys].every((key) => a[key] === b[key]);
};

/** True if the back is in pieces because of `splitWideBack`, and not changed by hand. */
export function hasSplitBack(product: Product, settings: Settings): boolean {
  const split = splitEdit(product, settings);
  return Boolean(split && sameEdit(sizeOf(product.panelEdits?.[BACK]), split));
}

/**
 * Cuts a back that is wider than a sheet into pieces, as is done in a workshop. The product
 * formulas give one piece, so this uses the same edits as the cut list. It keeps up with size
 * changes, and leaves a back that was edited by hand alone.
 * @param before the product and settings before the change, if there was one
 */
export function splitWideBack(
  product: Product, settings: Settings, before?: { product: Product; settings: Settings },
): Product {
  const back = product.panelEdits?.[BACK];
  const typed = back?.removed || Object.keys(sizeOf(back)).length > 0;
  if (typed && !(before && hasSplitBack(before.product, before.settings))) return product;
  return withBackSize(product, splitEdit(product, settings) ?? {});
}
