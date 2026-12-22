import type { Settings, TvUnit } from '../types';
import { backDimension, productContext } from './context';
import { ALL_EDGES, FRONT_EDGE, type ProductLayout } from './part';

/** Three bays: closed, open, closed. The top covers the sides and the doors. */
export function tvUnitLayout(product: TvUnit, settings: Settings): ProductLayout {
  const c = productContext(product, settings);
  const { rules } = c;
  const t = c.carcass.thickness;
  const belowTop = product.height - t;
  const innerHeight = belowTop - t;

  // If the space doesn't divide by 3 exactly, the open bay gets the extra mm.
  const baySpace = c.innerWidth - 2 * t;
  const closedBay = Math.floor(baySpace / 3);
  const openBay = baySpace - 2 * closedBay;

  const doors = {
    height: belowTop - 2 * rules.doorGap,
    // Covers the bay, the side and the partition, less a gap at each end.
    width: closedBay + 2 * t - 2 * rules.doorGap,
    count: 2,
  };
  const topDepth = product.depth - (rules.backMethod === 'overlay' ? c.back.thickness : 0);

  return {
    doors,
    parts: [
      // The ends of the top are visible too, because it sits over the sides.
      { key: 'top', name: 'Top', board: 'carcass', length: product.width, width: topDepth, quantity: 1, banded: ['l1', 'w1', 'w2'] },
      { key: 'side', name: 'Side', board: 'carcass', length: belowTop, width: c.carcassDepth, quantity: 2, banded: FRONT_EDGE },
      { key: 'bottom', name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, quantity: 1, banded: FRONT_EDGE },
      { key: 'partition', name: 'Partition', board: 'carcass', length: innerHeight, width: c.usableDepth, quantity: 2, banded: FRONT_EDGE },
      { key: 'openShelf', name: 'Open shelf', board: 'carcass', length: openBay - rules.shelfClearance, width: c.shelfDepth, quantity: product.options.openShelves, grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'back', name: 'Back', board: 'back', length: backDimension(rules, c.innerWidth, product.width), width: backDimension(rules, innerHeight, product.height), quantity: 1 },
      // These doors are wider than tall, so the grain runs across them, in line with the top.
      { key: 'door', name: 'Door', board: 'shutter', length: doors.height, width: doors.width, quantity: doors.count, grain: 'width', banded: ALL_EDGES },
    ],
  };
}
