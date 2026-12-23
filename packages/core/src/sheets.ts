import { cutSize } from './cutSize';
import type { Laminate, Mm, Panel, PanelFace, Settings, SheetMaterial } from './types';

/** Anything that comes in sheets: a board or a laminate. */
export type SheetType = SheetMaterial | Laminate;

export function sheetType(id: string, settings: Settings): SheetType | undefined {
  return settings.materials.find((m) => m.id === id) ?? settings.laminates.find((l) => l.id === id);
}

export const FACES: PanelFace[] = ['outer', 'inner'];

/** True if the direction matters when the panel, or the sunmica on it, is cut. */
export function hasGrain(panel: Pick<Panel, 'materialId' | 'faces'>, settings: Settings): boolean {
  return [panel.materialId, panel.faces?.outer, panel.faces?.inner].some(
    (id) => id !== undefined && sheetType(id, settings)?.hasGrain,
  );
}

/** A rectangle to cut: the board of a panel, or the sunmica for one of its sides. */
export interface Blank {
  panel: Panel;
  materialId: string;
  /** Only for sunmica. */
  face?: PanelFace;
  length: Mm;
  width: Mm;
}

/** What must be cut for one piece of a panel. */
export function blanksOf(panel: Panel, settings: Settings): Blank[] {
  const { edgeTrim, laminateAllowance } = settings.rules;
  const board = cutSize(panel, settings.edgeBands, settings.rules);
  const blanks: Blank[] = [{ panel, materialId: panel.materialId, ...board }];
  for (const face of FACES) {
    const laminate = settings.laminates.find((l) => l.id === panel.faces?.[face]);
    if (!laminate) continue;
    // The allowance is left out where it would make a panel that fits too big for the sheet.
    const most = Math.max(laminate.sheetLength, laminate.sheetWidth) - 2 * edgeTrim;
    const least = Math.min(laminate.sheetLength, laminate.sheetWidth) - 2 * edgeTrim;
    const isLong = board.length >= board.width;
    const extra = (size: Mm, room: Mm) => Math.max(size, Math.min(size + laminateAllowance, room));
    blanks.push({
      panel, materialId: laminate.id, face,
      length: extra(board.length, isLong ? most : least),
      width: extra(board.width, isLong ? least : most),
    });
  }
  return blanks;
}
