import { allSections, sectionOpenings, type CustomProduct, type LengthUnit, type Settings } from '@squarefoot/core';

/** Rectangles for the drawing, in mm from the top left. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Divider extends Rect {
  splitId: string;
  /** The section before it. */
  index: number;
  kind: 'shelf' | 'partition';
  /** The space from one neighbour to the other, along which it can move. */
  from: number;
  to: number;
  /** Where the split starts, as moves are given from there. */
  start: number;
}

export interface Plan {
  /** Every section, also those that are split. */
  sections: Map<string, Rect>;
  /** The openings themselves. */
  leaves: string[];
  dividers: Divider[];
}

/** What can be dragged, or null if the product can't be made as it is. */
export function planOf(product: CustomProduct, settings: Settings): Plan | null {
  const openings = sectionOpenings(product, settings);
  if (!openings) return null;
  const all = allSections(product.options.root);
  const sections = new Map([...openings].map(([id, o]) => [id, { ...o, y: product.height - o.y - o.height }]));
  const dividers = all.flatMap((parent) => {
    if (!parent.split) return [];
    const { into, sections: children } = parent.split;
    const area = sections.get(parent.id)!;
    return children.slice(1).map((child, index): Divider => {
      const a = sections.get(children[index]!.id)!;
      const b = sections.get(child.id)!;
      return into === 'columns'
        ? { splitId: parent.id, index, kind: 'partition', x: a.x + a.width, y: a.y, width: b.x - a.x - a.width, height: a.height, from: a.x, to: b.x + b.width, start: area.x }
        : { splitId: parent.id, index, kind: 'shelf', x: a.x, y: a.y + a.height, width: a.width, height: b.y - a.y - a.height, from: a.y, to: b.y + b.height, start: area.y };
    });
  });
  return { sections, dividers, leaves: all.filter((s) => !s.split).map((s) => s.id) };
}

export const contains = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** The opening at or closest to a point. */
export function nearest({ leaves, sections }: Plan, x: number, y: number): string {
  const distance = (id: string) => {
    const r = sections.get(id)!;
    return Math.hypot(Math.max(r.x - x, 0, x - r.x - r.width), Math.max(r.y - y, 0, y - r.y - r.height));
  };
  return leaves.reduce((best, id) => (distance(id) < distance(best) ? id : best));
}

/** The rectangle around several. */
export function around(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x, y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  };
}

/** Sizes that are easy to measure: 10 mm, or half an inch. */
const STEP: Record<LengthUnit, number> = { mm: 10, cm: 10, inch: 12.7, feet: 12.7 };
/** Closer to the middle than this share of the space, a board goes exactly there. */
const MIDDLE = 0.03;

/**
 * Where a board goes when it is dropped at `at`: its middle, so that the space before it is a round size.
 * @param from start of the space it is dropped in
 */
export function snap(at: number, from: number, to: number, thickness: number, unit: LengthUnit): number {
  const middle = (from + to) / 2;
  if (Math.abs(at - middle) < (to - from) * MIDDLE) return middle;
  const before = Math.round((at - from - thickness / 2) / STEP[unit]) * STEP[unit];
  return from + Math.round(before) + thickness / 2;
}
