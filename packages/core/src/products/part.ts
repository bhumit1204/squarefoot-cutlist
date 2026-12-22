import type { GrainDirection, Mm, PanelEdges } from '../types';

/** What a product formula returns: one part, with the quantity for a single unit. */
export interface Part {
  key: string;
  name: string;
  board: 'carcass' | 'back' | 'shutter';
  length: Mm;
  width: Mm;
  quantity: number;
  /** Used only if the material has grain. Defaults to 'length'. */
  grain?: GrainDirection;
  /** Which edges to band. The product's carcass or shutter edge band is used. */
  banded?: (keyof PanelEdges)[];
}

/** A door shape, used to count hinges and handles. */
export interface Doors {
  height: Mm;
  width: Mm;
  count: number;
}

export interface ProductLayout {
  parts: Part[];
  doors: Doors;
  /** Hanging rods for each unit, if the product has any. */
  rod?: { hardwareId: string; length: Mm; count: number };
}

export const ALL_EDGES: (keyof PanelEdges)[] = ['l1', 'l2', 'w1', 'w2'];
/** Carcass parts are listed with the front edge along their length. */
export const FRONT_EDGE: (keyof PanelEdges)[] = ['l1'];
