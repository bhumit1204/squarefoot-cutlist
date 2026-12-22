import { productProblem } from '../order';
import { buildPanels } from '../products/build';
import { WIDEST_DOOR } from '../wardrobeDoors';
import type { Mm, NewRecord, Product, Settings } from '../types';

/** Common workshop rules of thumb, not a calculation of strength. To confirm with the client. */
export const BUILD_LIMITS = {
  /** The widest hinged door, and what applies to low ones, which weigh less. */
  tallDoorWidth: WIDEST_DOOR,
  lowDoorWidth: 750,
  /** Up to this height a door counts as low. */
  lowDoorHeight: 900,
  /** The longest shelf without a support in the middle. */
  shelfLength: 900,
};

/** A door or shelf that may sag after a while. */
export interface BuildProblem {
  kind: 'wideDoor' | 'longShelf';
  productId: string;
  size: Mm;
  most: Mm;
}

const noRecord: NewRecord = () => ({ id: '', createdAt: '', updatedAt: '' });

/** Nothing for a product that can't be made at all, as that is reported elsewhere. */
export function checkBuild(product: Product, settings: Settings): BuildProblem[] {
  if (productProblem(product, settings)) return [];
  const problems: BuildProblem[] = [];
  const panels = buildPanels(product, settings, noRecord);

  // A door's length is its height.
  const door = panels.find((p) => p.partKey === 'door');
  if (door) {
    const most = door.length > BUILD_LIMITS.lowDoorHeight ? BUILD_LIMITS.tallDoorWidth : BUILD_LIMITS.lowDoorWidth;
    if (door.width > most) problems.push({ kind: 'wideDoor', productId: product.id, size: door.width, most });
  }
  const longest = Math.max(0, ...panels.filter((p) => /shelf/i.test(p.partKey ?? '') && p.quantity > 0).map((p) => p.length));
  if (longest > BUILD_LIMITS.shelfLength) {
    problems.push({ kind: 'longShelf', productId: product.id, size: longest, most: BUILD_LIMITS.shelfLength });
  }
  return problems;
}
