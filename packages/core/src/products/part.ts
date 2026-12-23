import type { BoardRole, GrainDirection, HardwareUse, Mm, PanelEdges } from '../types';

/**
 * A block in one unit of a product, for the drawings. x runs from the left, y up from the
 * floor and z from the rear to the front. Positions can end in half a mm.
 */
export interface Box {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface Place extends Box {
  /** How a door or drawer opens: the side it is hinged on, pulled out, or slid by this much. */
  opens?: 'left' | 'right' | 'pull' | { slide: number };
  /** Doors and drawer fronts. */
  handle?: boolean;
}

/** What a product formula returns: one part, with a place for each piece in a single unit. */
export interface Part {
  key: string;
  name: string;
  board: BoardRole;
  length: Mm;
  width: Mm;
  places: Place[];
  /** Used only if the material has grain. Defaults to 'length'. */
  grain?: GrainDirection;
  /** Which edges to band. The product's carcass or shutter edge band is used. */
  banded?: (keyof PanelEdges)[];
}

export interface ProductLayout {
  parts: Part[];
  /** Hinged doors, by height. They decide the number of hinges. */
  hinged: { height: Mm; count: number }[];
  handles: number;
  rods: Box[];
  /** Everything else, for one unit. */
  hardware: HardwareUse[];
}

export const ALL_EDGES: (keyof PanelEdges)[] = ['l1', 'l2', 'w1', 'w2'];
/** Carcass parts are listed with the front edge along their length. */
export const FRONT_EDGE: (keyof PanelEdges)[] = ['l1'];

const ROD = 25;
/** From the rod to the shelf or top above it. */
const ROD_BELOW = 60;

/** A hanging rod in the middle of the depth, below something at height `top`. */
export function rodAt(x: number, length: number, top: number, z: number, depth: number): Box {
  return { x, y: top - ROD_BELOW - ROD, z: z + (depth - ROD) / 2, width: length, height: ROD, depth: ROD };
}

/** The bottom of each of `count` boards that divide a space evenly, from the top down. */
export function spread(count: number, bottom: number, height: number, thickness: number): number[] {
  const gap = (height - count * thickness) / (count + 1);
  return Array.from({ length: count }, (_, i) => bottom + height - (i + 1) * (gap + thickness));
}
