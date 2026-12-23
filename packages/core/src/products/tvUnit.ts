import type { Settings, TvUnit } from '../types';
import { backDimension, backPlace, productContext } from './context';
import { ALL_EDGES, FRONT_EDGE, spread, type Place, type ProductLayout } from './part';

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

  const doorHeight = belowTop - 2 * rules.doorGap;
  // Covers the bay, the side and the partition, less a gap at each end.
  const doorWidth = closedBay + 2 * t - 2 * rules.doorGap;
  const topDepth = product.depth - (rules.backMethod === 'overlay' ? c.back.thickness : 0);
  const backWidth = backDimension(rules, c.innerWidth, product.width);
  const backHeight = backDimension(rules, innerHeight, product.height);
  const shelfLength = openBay - rules.shelfClearance;
  const openX = 2 * t + closedBay;

  const upright = (x: number) => ({ x, y: 0, z: c.carcassZ, width: t, height: belowTop, depth: c.carcassDepth });
  const partition = (x: number) => ({ x, y: t, z: c.usableZ, width: t, height: innerHeight, depth: c.usableDepth });
  const door = (x: number, opens: 'left' | 'right'): Place => ({
    x, y: rules.doorGap, z: c.frontZ, width: doorWidth, height: doorHeight, depth: c.shutter.thickness, opens, handle: true,
  });

  return {
    hinged: [{ height: doorHeight, count: 2 }],
    handles: 2,
    rods: [],
    hardware: [],
    parts: [
      // The ends of the top are visible too, because it sits over the sides.
      { key: 'top', name: 'Top', board: 'carcass', length: product.width, width: topDepth, places: [{ x: 0, y: belowTop, z: product.depth - topDepth, width: product.width, height: t, depth: topDepth }], banded: ['l1', 'w1', 'w2'] },
      { key: 'side', name: 'Side', board: 'carcass', length: belowTop, width: c.carcassDepth, places: [upright(0), upright(product.width - t)], banded: FRONT_EDGE },
      { key: 'bottom', name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, places: [{ x: t, y: 0, z: c.carcassZ, width: c.innerWidth, height: t, depth: c.carcassDepth }], banded: FRONT_EDGE },
      { key: 'partition', name: 'Partition', board: 'carcass', length: innerHeight, width: c.usableDepth, places: [partition(openX - t), partition(openX + openBay)], banded: FRONT_EDGE },
      { key: 'openShelf', name: 'Open shelf', board: 'carcass', length: shelfLength, width: c.shelfDepth, places: spread(product.options.openShelves, t, innerHeight, t).map((y) => ({ x: openX + rules.shelfClearance / 2, y, z: c.usableZ, width: shelfLength, height: t, depth: c.shelfDepth })), grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'back', name: 'Back', board: 'back', length: backWidth, width: backHeight, places: [backPlace(c, product.width, backWidth, backHeight, t, 0)] },
      // These doors are wider than tall, so the grain runs across them, in line with the top.
      { key: 'door', name: 'Door', board: 'shutter', length: doorHeight, width: doorWidth, places: [door(rules.doorGap, 'left'), door(product.width - rules.doorGap - doorWidth, 'right')], grain: 'width', banded: ALL_EDGES },
    ],
  };
}
