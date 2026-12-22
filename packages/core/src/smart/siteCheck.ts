import { orderToCut } from '../sizeAdjust';
import type { Mm, Order } from '../types';
import type { Change, Side } from './ideas';

/** The customer's home. 0 means it wasn't measured. */
export interface Site {
  /** Floor to ceiling, or to the false ceiling. */
  ceiling: Mm;
  /** The inside of the lift. */
  lift: { width: Mm; depth: Mm; height: Mm };
}

export type SiteProblem =
  /** Higher than the room. */
  | { kind: 'tooTall'; productId: string; most: Mm }
  /** It stands in the room, but can't be tilted up after being put together on the floor. */
  | { kind: 'cannotTilt'; productId: string; needs: Mm; most: Mm }
  /** A part that doesn't go in the lift, even at an angle. */
  | { kind: 'notInLift'; productId: string | null; panelId: string };

/** Free space above a cabinet while it is tilted up. */
const TILT_ROOM: Mm = 10;
/** Kept free inside the lift in both directions, for hands and for the thickness of the part. */
const LIFT_ROOM: Mm = 50;

/** The room a cabinet needs to be tilted up. While it is tilted, it is as high as the diagonal of its side. */
const tiltHeight = (height: Mm, depth: Mm): Mm => Math.ceil(Math.hypot(height, depth)) + TILT_ROOM;

/** False if a change would give a cabinet that can't be tilted up in the room. */
export function changeFitsRoom(change: Change, order: Order, { ceiling }: Site): boolean {
  const product = change.kind === 'add' ? change.product : order.products.find((p) => p.id === change.productId);
  if (!product || ceiling === 0) return true;
  const size = (side: Side) => (change.kind === 'resize' && change.side === side ? change.to : product[side]);
  return tiltHeight(size('height'), size('depth')) <= ceiling;
}

/** Finds what won't go into the customer's home, while the sizes can still be changed. */
export function checkSite(order: Order, site: Site): SiteProblem[] {
  const problems: SiteProblem[] = [];
  const { ceiling, lift } = site;

  if (ceiling > 0) {
    for (const { id, height, depth } of order.products) {
      const needs = tiltHeight(height, depth);
      const most = Math.max(0, Math.floor(Math.sqrt(Math.max(0, (ceiling - TILT_ROOM) ** 2 - depth ** 2)) / 10) * 10);
      if (height > ceiling) problems.push({ kind: 'tooTall', productId: id, most });
      else if (needs > ceiling) problems.push({ kind: 'cannotTilt', productId: id, needs, most });
    }
  }

  if (lift.width > 0 && lift.depth > 0 && lift.height > 0) {
    // The most room is upright, from one corner of the floor to the opposite one.
    const across = Math.hypot(lift.width, lift.depth) - LIFT_ROOM;
    const up = lift.height - LIFT_ROOM;
    for (const panel of orderToCut(order).panels) {
      if (!fitsInside(panel.length, panel.width, across, up)) {
        problems.push({ kind: 'notInLift', productId: panel.productId, panelId: panel.id });
      }
    }
  }
  return problems;
}

/** Whether a rectangle fits in another one, at any angle. */
export function fitsInside(length: Mm, width: Mm, roomLength: Mm, roomWidth: Mm): boolean {
  const [p, q] = length > width ? [length, width] : [width, length];
  const [a, b] = roomLength > roomWidth ? [roomLength, roomWidth] : [roomWidth, roomLength];
  if (p <= a) return q <= b;
  // Too long to lie straight. This is the known condition for turning it (Carver, 1957).
  return q <= b && b >= (2 * p * q * a + (p * p - q * q) * Math.sqrt(p * p + q * q - a * a)) / (p * p + q * q);
}
