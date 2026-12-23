import type { Mm, PanelFace, Placement, SheetRect } from '../types';

/** One way a piece may lie on the sheet. */
export interface Orientation {
  length: Mm;
  width: Mm;
  rotated: boolean;
}

/** A single piece to cut, with every orientation its grain allows. */
export interface Piece {
  panelId: string;
  /** Only for sunmica. */
  face?: PanelFace;
  orientations: Orientation[];
}

export interface PackedSheet {
  placed: Placement[];
  free: SheetRect[];
}

/** Ways to rate a free rectangle for a piece. The lowest score wins. */
export const FIT_RULES = {
  shortSide: (dx: Mm, dy: Mm) => Math.min(dx, dy),
  longSide: (dx: Mm, dy: Mm) => Math.max(dx, dy),
  area: (dx: Mm, dy: Mm, space: SheetRect) =>
    space.length * space.width - (space.length - dx) * (space.width - dy),
};

/**
 * Ways to choose the first cut beside a placed piece. True means the cut runs along the
 * sheet length, so the leftover above the piece keeps the full length of the space.
 */
export const SPLIT_RULES = {
  shorterLeftover: (dx: Mm, dy: Mm) => dx < dy,
  longerLeftover: (dx: Mm, dy: Mm) => dx >= dy,
  alongLength: () => true,
  acrossLength: () => false,
};

export interface Strategy {
  fit: keyof typeof FIT_RULES;
  split: keyof typeof SPLIT_RULES;
}

/**
 * Cuts the space around a piece placed in its corner into two rectangles.
 * Always splitting right across the space is what keeps the layout cuttable on a panel saw.
 */
function splitSpace(
  space: SheetRect, piece: Orientation, kerf: Mm, splitRule: Strategy['split'],
): SheetRect[] {
  const dx = space.length - piece.length;
  const dy = space.width - piece.width;
  const alongLength = SPLIT_RULES[splitRule](dx, dy);
  const right: SheetRect = {
    x: space.x + piece.length + kerf,
    y: space.y,
    length: dx - kerf,
    width: alongLength ? piece.width : space.width,
  };
  const above: SheetRect = {
    x: space.x,
    y: space.y + piece.width + kerf,
    length: alongLength ? space.length : piece.length,
    width: dy - kerf,
  };
  // A leftover no wider than the blade turns to sawdust.
  return [right, above].filter((r) => r.length > 0 && r.width > 0);
}

/**
 * Places the pieces in the given order, each in the best-rated free space on any open
 * sheet. Opens a new sheet when none has room, up to maxSheets. Pieces that then have no
 * room are left over. Each piece must fit on an empty sheet.
 */
export function pack(
  pieces: Piece[], usable: SheetRect, kerf: Mm, strategy: Strategy, maxSheets = Infinity,
): { sheets: PackedSheet[]; leftOver: Piece[] } {
  const rate = FIT_RULES[strategy.fit];
  const sheets: PackedSheet[] = [];
  const leftOver: Piece[] = [];

  const place = (piece: Piece): boolean => {
    let best: { sheet: PackedSheet; index: number; orientation: Orientation } | undefined;
    let bestScore = Infinity;
    for (const sheet of sheets) {
      for (let index = 0; index < sheet.free.length; index++) {
        const space = sheet.free[index]!;
        for (const orientation of piece.orientations) {
          const dx = space.length - orientation.length;
          const dy = space.width - orientation.width;
          if (dx < 0 || dy < 0) continue;
          const score = rate(dx, dy, space);
          if (score < bestScore) {
            bestScore = score;
            best = { sheet, index, orientation };
          }
        }
      }
    }
    if (!best) return false;

    const { sheet, index, orientation } = best;
    const space = sheet.free[index]!;
    sheet.free.splice(index, 1, ...splitSpace(space, orientation, kerf, strategy.split));
    sheet.placed.push({ panelId: piece.panelId, ...(piece.face && { face: piece.face }), x: space.x, y: space.y, ...orientation });
    return true;
  };

  for (const piece of pieces) {
    if (place(piece)) continue;
    if (sheets.length >= maxSheets) {
      leftOver.push(piece);
      continue;
    }
    sheets.push({ placed: [], free: [usable] });
    if (!place(piece)) throw new Error(`Piece is larger than the sheet: ${piece.panelId}`);
  }
  return { sheets, leftOver };
}
