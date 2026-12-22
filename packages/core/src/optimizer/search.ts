import type { Mm, SheetRect } from '../types';
import { FIT_RULES, SPLIT_RULES, pack, type PackedSheet, type Piece, type Strategy } from './pack';

const MAX_SHUFFLES = 400;
/** Large jobs get fewer shuffles, so that the time stays reasonable. */
const PIECES_TO_SHUFFLE = 40_000;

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

/** Tries many orders and rules. Fewest sheets wins, then the largest single leftover. */
export function findBestPacking(pieces: Piece[], usable: SheetRect, kerf: Mm): PackedSheet[] {
  if (pieces.length === 0) return [];
  let best: PackedSheet[] | undefined;
  let bestFree = 0;

  const attempt = (order: Piece[], strategy: Strategy): void => {
    const sheets = pack(order, usable, kerf, strategy);
    const free = largestFreeArea(sheets);
    if (
      !best ||
      sheets.length < best.length ||
      (sheets.length === best.length && free > bestFree)
    ) {
      best = sheets;
      bestFree = free;
    }
  };

  for (const measure of ORDERS) {
    const order = [...pieces].sort((a, b) => measure(b) - measure(a));
    for (const strategy of STRATEGIES) attempt(order, strategy);
  }

  const random = seededRandom(pieces.length);
  const shuffles = Math.min(MAX_SHUFFLES, Math.ceil(PIECES_TO_SHUFFLE / pieces.length));
  for (let i = 0; i < shuffles; i++) {
    // Keeps the order roughly by size: each piece's measure is varied by up to 40% either way.
    const measure = ORDERS[i % ORDERS.length]!;
    const order = pieces
      .map((piece) => ({ piece, key: measure(piece) * (0.6 + 0.8 * random()) }))
      .sort((a, b) => b.key - a.key)
      .map(({ piece }) => piece);
    attempt(order, STRATEGIES[Math.floor(random() * STRATEGIES.length)]!);
  }
  return best!;
}
