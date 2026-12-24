import type { Mm, PanelFace, SheetRect } from '../types';
import { FIT_RULES, SPLIT_RULES, pack, type PackedSheet, type Piece, type Strategy } from './pack';

/** Large jobs get fewer attempts, so that the time stays reasonable. */
const attemptsFor = (pieces: number, max: number, piecesToPlace: number) =>
  Math.min(max, Math.ceil(piecesToPlace / pieces));
const MAX_SHUFFLES = 2_000;
const PIECES_TO_SHUFFLE = 60_000;
const MAX_REPACKS = 6_000;
const PIECES_TO_REPACK = 150_000;

const STRATEGIES: Strategy[] = (Object.keys(FIT_RULES) as Strategy['fit'][]).flatMap((fit) =>
  (Object.keys(SPLIT_RULES) as Strategy['split'][]).map((split) => ({ fit, split })),
);

const size = (piece: Piece) => piece.orientations[0]!;
/** Ways to order the pieces. Big ones go first, as they are the hardest to place. */
const ORDERS: ((piece: Piece) => number)[] = [
  (p) => size(p).length * size(p).width,
  (p) => Math.max(size(p).length, size(p).width),
  (p) => size(p).length,
  (p) => size(p).width,
];

/** Small seeded random generator (mulberry32), so the same job always gives the same layout. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function largestFreeArea(sheets: PackedSheet[]): number {
  return Math.max(0, ...sheets.flatMap((s) => s.free.map((r) => r.length * r.width)));
}

const pieceArea = (pieces: Piece[]) =>
  pieces.reduce((sum, p) => sum + size(p).length * size(p).width, 0);

/** No layout can use fewer sheets than this. Each piece also uses up a blade width each way. */
function fewestPossible(pieces: Piece[], usable: SheetRect, kerf: Mm): number {
  const needed = pieces.reduce((sum, p) => sum + (size(p).length + kerf) * (size(p).width + kerf), 0);
  return Math.ceil(needed / ((usable.length + kerf) * (usable.width + kerf)));
}

const MAX_FILL_SHUFFLES = 300;

/** Puts as much as possible on one leftover from stock. null if nothing fits. */
export function fillOffcut(pieces: Piece[], usable: SheetRect, kerf: Mm): { sheet: PackedSheet; rest: Piece[] } | null {
  const fits = (o: { length: Mm; width: Mm }) => o.length <= usable.length && o.width <= usable.width;
  const original = new Map<Piece, Piece>();
  for (const piece of pieces) {
    const orientations = piece.orientations.filter(fits);
    if (orientations.length > 0) original.set({ ...piece, orientations }, piece);
  }
  const small = [...original.keys()];
  if (small.length === 0) return null;

  let best: { sheet: PackedSheet; leftOver: Piece[] } | undefined;
  let bestArea = 0;
  const total = pieceArea(small);
  const consider = (order: Piece[], strategy: Strategy) => {
    const { sheets, leftOver } = pack(order, usable, kerf, strategy, 1);
    const placed = total - pieceArea(leftOver);
    if (placed > bestArea) {
      best = { sheet: sheets[0]!, leftOver };
      bestArea = placed;
    }
  };
  for (const measure of ORDERS) {
    const order = [...small].sort((a, b) => measure(b) - measure(a));
    for (const strategy of STRATEGIES) consider(order, strategy);
  }
  const random = seededRandom(small.length);
  const shuffles = attemptsFor(small.length, MAX_FILL_SHUFFLES, PIECES_TO_SHUFFLE);
  for (let i = 0; i < shuffles; i++) {
    const measure = ORDERS[i % ORDERS.length]!;
    const order = small.map((piece) => ({ piece, key: measure(piece) * (0.6 + 0.8 * random()) })).sort((a, b) => b.key - a.key).map((k) => k.piece);
    consider(order, STRATEGIES[Math.floor(random() * STRATEGIES.length)]!);
  }
  const placed = new Set(small.filter((p) => !best!.leftOver.includes(p)).map((p) => original.get(p)!));
  return { sheet: best!.sheet, rest: pieces.filter((p) => !placed.has(p)) };
}

/** Tries many orders and rules. Fewest sheets wins, then the largest single leftover. */
export function findBestPacking(pieces: Piece[], usable: SheetRect, kerf: Mm): PackedSheet[] {
  if (pieces.length === 0) return [];
  let best: PackedSheet[] = [];
  let bestFree = 0;

  const consider = (sheets: PackedSheet[]): void => {
    const free = largestFreeArea(sheets);
    if (
      best.length === 0 ||
      sheets.length < best.length ||
      (sheets.length === best.length && free > bestFree)
    ) {
      best = sheets;
      bestFree = free;
    }
  };

  for (const measure of ORDERS) {
    const order = [...pieces].sort((a, b) => measure(b) - measure(a));
    for (const strategy of STRATEGIES) consider(pack(order, usable, kerf, strategy).sheets);
  }

  const random = seededRandom(pieces.length);
  const pick = <T>(from: T[]): T => from[Math.floor(random() * from.length)]!;
  /** Keeps the order roughly by size: each piece's measure is varied by up to 40% either way. */
  const shuffle = (list: Piece[], measure: (piece: Piece) => number): Piece[] =>
    list
      .map((piece) => ({ piece, key: measure(piece) * (0.6 + 0.8 * random()) }))
      .sort((a, b) => b.key - a.key)
      .map(({ piece }) => piece);

  const shuffles = attemptsFor(pieces.length, MAX_SHUFFLES, PIECES_TO_SHUFFLE);
  for (let i = 0; i < shuffles; i++) {
    const order = shuffle(pieces, ORDERS[i % ORDERS.length]!);
    consider(pack(order, usable, kerf, pick(STRATEGIES)).sheets);
  }

  // Every piece of a panel is the same, so any of them can stand for a placed one.
  const key = (p: { panelId: string; face?: PanelFace }) => `${p.panelId} ${p.face}`;
  const pieceOf = new Map(pieces.map((p) => [key(p), p]));
  const piecesOn = (sheet: PackedSheet) => sheet.placed.map((p) => pieceOf.get(key(p))!);

  /**
   * Takes the emptiest sheet away and works its pieces into the others: one or two sheets
   * at a time are laid out again together with the pieces still to place. A change is kept
   * when no more area is left to place than before, so pieces can also swap sheets.
   */
  const emptyOneSheet = (from: PackedSheet[]): PackedSheet[] => {
    const areas = from.map((sheet) => pieceArea(piecesOn(sheet)));
    const emptiest = areas.indexOf(Math.min(...areas));
    const kept = from.filter((_, i) => i !== emptiest);
    let toPlace = piecesOn(from[emptiest]!);
    let areaToPlace = areas[emptiest]!;

    const piecesPerRepack = (2 * pieces.length) / from.length;
    const repacks = attemptsFor(piecesPerRepack, MAX_REPACKS, PIECES_TO_REPACK);
    for (let i = 0; i < repacks && toPlace.length > 0; i++) {
      const chosen = [...new Set([pick([...kept.keys()]), pick([...kept.keys()])])];
      const together = [...chosen.flatMap((c) => piecesOn(kept[c]!)), ...toPlace];
      const { sheets, leftOver } = pack(
        shuffle(together, pick(ORDERS)), usable, kerf, pick(STRATEGIES), chosen.length,
      );
      const area = pieceArea(leftOver);
      if (area > areaToPlace) continue;
      const emptied = chosen.filter((_, j) => !sheets[j]);
      chosen.forEach((c, j) => { if (sheets[j]) kept[c] = sheets[j]; });
      for (const c of emptied.sort((a, b) => b - a)) kept.splice(c, 1);
      toPlace = leftOver;
      areaToPlace = area;
    }
    if (toPlace.length === 0) return kept;
    // Not all of them fitted. What is left goes on a last sheet, which is often emptier now.
    const order = [...toPlace].sort((a, b) => ORDERS[0]!(b) - ORDERS[0]!(a));
    return [...kept, ...pack(order, usable, kerf, STRATEGIES[0]!).sheets];
  };

  const fewest = fewestPossible(pieces, usable, kerf);
  while (best.length > fewest) {
    const before = best.length;
    consider(emptyOneSheet(best));
    if (best.length === before) break;
  }
  return best;
}
