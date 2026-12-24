import { blanksOf, sheetType, type Blank, type SheetType } from '../sheets';
import type {
  CuttingRules, OptimizeResult, Panel, Settings, SheetLayout, SheetRect, SheetUsage, StockOffcut,
} from '../types';
import type { Orientation, PackedSheet, Piece } from './pack';
import { fillOffcut, findBestPacking } from './search';

/** The orientations that keep the panel's grain in line with the sheet's. */
function orientationsFor({ panel, length, width }: Blank, sheet: SheetType): Orientation[] {
  if (length <= 0 || width <= 0) {
    throw new Error(`${panel.name}: cut size would be ${length} × ${width} mm`);
  }
  const straight = { length, width, rotated: false };
  const turned = { length: width, width: length, rotated: true };
  if (!sheet.hasGrain || panel.grain === 'none') {
    return length === width ? [straight] : [straight, turned];
  }
  return panel.grain === 'length' ? [straight] : [turned];
}

function isUsableOffcut(rect: Pick<SheetRect, 'length' | 'width'>, rules: CuttingRules): boolean {
  const { minOffcutLength: a, minOffcutWidth: b } = rules;
  return (rect.length >= a && rect.width >= b) || (rect.length >= b && rect.width >= a);
}

const area = (rects: SheetRect[]) => rects.reduce((sum, r) => sum + r.length * r.width, 0);

/** How well the given sheets are used. They may be of different materials. `materials` has all of them. */
export function sheetUsage(sheets: SheetLayout[], materials: SheetType[]): SheetUsage {
  const total = sheets.reduce((sum, sheet) => {
    if (sheet.stockOffcut) return sum + sheet.stockOffcut.length * sheet.stockOffcut.width;
    const { sheetLength, sheetWidth } = materials.find((m) => m.id === sheet.materialId)!;
    return sum + sheetLength * sheetWidth;
  }, 0);
  const share = (part: number) => (total === 0 ? 0 : Math.round((part * 10_000) / total));
  const utilisation = share(area(sheets.flatMap((s) => s.placements)));
  return {
    sheets: sheets.filter((s) => !s.stockOffcut).length,
    utilisation,
    wastage: total === 0 ? 0 : 10_000 - utilisation,
    usableOffcuts: share(area(sheets.flatMap((s) => s.offcuts))),
  };
}

/**
 * Lays all panels out on sheets, one material at a time, and then their sunmica on sheets of its own.
 * This can take a moment on big jobs, so apps should run it off the UI thread.
 * @param stockOffcuts leftovers to fill before any new sheet. One that is of no use is left out of the result.
 */
export function optimize(panels: Panel[], settings: Settings, stockOffcuts: StockOffcut[] = []): OptimizeResult {
  const { rules } = settings;
  const result: OptimizeResult = { sheets: [], perMaterial: [], unplaced: [] };

  // Boards first, each kind in the order in which it first appears.
  const blanks = panels.flatMap((panel) => blanksOf(panel, settings)).sort((a, b) => Number(!!a.face) - Number(!!b.face));

  for (const materialId of new Set(blanks.map((b) => b.materialId))) {
    const material = sheetType(materialId, settings);
    if (!material) throw new Error(`Material not found: ${materialId}`);
    const usable: SheetRect = {
      x: rules.edgeTrim,
      y: rules.edgeTrim,
      length: material.sheetLength - 2 * rules.edgeTrim,
      width: material.sheetWidth - 2 * rules.edgeTrim,
    };
    const fits = (o: { length: number; width: number }) =>
      o.length <= usable.length && o.width <= usable.width;

    const pieces: Piece[] = [];
    for (const blank of blanks.filter((b) => b.materialId === materialId)) {
      const { panel, face } = blank;
      const all = orientationsFor(blank, material);
      const orientations = all.filter(fits);
      if (orientations.length > 0) {
        for (let i = 0; i < panel.quantity; i++) pieces.push({ panelId: panel.id, ...(face && { face }), orientations });
        continue;
      }
      const { length, width } = all[0]!;
      const sizes = `${length} × ${width} mm, but the usable sheet is ${usable.length} × ${usable.width} mm`;
      result.unplaced.push({
        panelId: panel.id,
        ...(face && { face }),
        quantity: panel.quantity,
        reason: fits({ length: width, width: length })
          ? `Fits only across the grain: needs ${sizes}`
          : `Too big: needs ${sizes}`,
      });
    }

    // The smallest first, so that small pieces don't take up the large ones. Their edges are
    // sawn already, so nothing is trimmed.
    let rest = pieces;
    const onOffcuts: { sheet: PackedSheet; stockOffcut: StockOffcut }[] = [];
    const stock = stockOffcuts.filter((o) => o.materialId === materialId).sort((a, b) => a.length * a.width - b.length * b.width);
    for (const stockOffcut of stock) {
      const filled = fillOffcut(rest, { x: 0, y: 0, length: stockOffcut.length, width: stockOffcut.width }, rules.kerf);
      if (!filled) continue;
      onOffcuts.push({ sheet: filled.sheet, stockOffcut });
      rest = filled.rest;
    }

    const all: { sheet: PackedSheet; stockOffcut?: StockOffcut }[] =
      [...findBestPacking(rest, usable, rules.kerf).map((sheet) => ({ sheet })), ...onOffcuts];
    const layouts = all.map(({ sheet, stockOffcut }, i): SheetLayout => ({
      materialId,
      sheetNumber: i + 1,
      ...(stockOffcut && { stockOffcut }),
      placements: sheet.placed,
      offcuts: sheet.free
        .filter((r) => isUsableOffcut(r, rules))
        .sort((a, b) => b.length * b.width - a.length * a.width),
    }));
    result.sheets.push(...layouts);
    result.perMaterial.push({ materialId, ...sheetUsage(layouts, [material]) });
  }
  return result;
}

/** The leftovers from stock that at least one piece of these panels fits on. */
export function fittingOffcuts<T extends StockOffcut>(panels: Panel[], settings: Settings, stock: T[]): T[] {
  const blanks = panels.flatMap((panel) => blanksOf(panel, settings));
  return stock.filter((offcut) => blanks.some((blank) => {
    const material = blank.materialId === offcut.materialId && sheetType(blank.materialId, settings);
    return material && orientationsFor(blank, material).some((o) => o.length <= offcut.length && o.width <= offcut.width);
  }));
}
