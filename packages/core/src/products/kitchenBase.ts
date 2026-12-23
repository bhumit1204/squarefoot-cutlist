import type { KitchenBase, Settings } from '../types';
import { backDimension, backPlace, productContext } from './context';
import { ALL_EDGES, FRONT_EDGE, spread, type ProductLayout } from './part';

/** 1 or 2 doors. Height leaves out the legs and countertop. Two rails take the place of a top. */
export function kitchenBaseLayout(product: KitchenBase, settings: Settings): ProductLayout {
  const c = productContext(product, settings);
  const { rules } = c;
  const t = c.carcass.thickness;
  const aboveBottom = product.height - t;
  const doorCount = product.options.doors;

  const doorHeight = product.height - 2 * rules.doorGap;
  const doorWidth = Math.floor((product.width - (doorCount + 1) * rules.doorGap) / doorCount);
  // There is no top panel, so only the bottom end of the back sits in a groove.
  const backHeight = backDimension(rules, aboveBottom, product.height, 1);
  const backWidth = backDimension(rules, c.innerWidth, product.width);
  const shelfLength = c.innerWidth - rules.shelfClearance;

  const upright = (x: number) => ({ x, y: 0, z: c.carcassZ, width: t, height: product.height, depth: c.carcassDepth });
  const rail = (z: number) => ({ x: t, y: aboveBottom, z, width: c.innerWidth, height: t, depth: rules.railWidth });

  return {
    hinged: [{ height: doorHeight, count: doorCount }],
    handles: doorCount,
    rods: [],
    hardware: [],
    parts: [
      { key: 'side', name: 'Side', board: 'carcass', length: product.height, width: c.carcassDepth, places: [upright(0), upright(product.width - t)], banded: FRONT_EDGE },
      { key: 'bottom', name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, places: [{ x: t, y: 0, z: c.carcassZ, width: c.innerWidth, height: t, depth: c.carcassDepth }], banded: FRONT_EDGE },
      // Two parts, because only the front rail has a visible edge to band.
      { key: 'frontRail', name: 'Top rail (front)', board: 'carcass', length: c.innerWidth, width: rules.railWidth, places: [rail(c.frontZ - rules.railWidth)], banded: FRONT_EDGE },
      { key: 'rearRail', name: 'Top rail (rear)', board: 'carcass', length: c.innerWidth, width: rules.railWidth, places: [rail(c.usableZ)] },
      { key: 'shelf', name: 'Shelf', board: 'carcass', length: shelfLength, width: c.shelfDepth, places: spread(product.options.shelves, t, aboveBottom - t, t).map((y) => ({ x: t + rules.shelfClearance / 2, y, z: c.usableZ, width: shelfLength, height: t, depth: c.shelfDepth })), grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'back', name: 'Back', board: 'back', length: backHeight, width: backWidth, places: [backPlace(c, product.width, backWidth, backHeight, t, 0)] },
      {
        key: 'door', name: 'Door', board: 'shutter', length: doorHeight, width: doorWidth, banded: ALL_EDGES,
        places: Array.from({ length: doorCount }, (_, i) => ({
          x: rules.doorGap + i * (doorWidth + rules.doorGap), y: rules.doorGap, z: c.frontZ,
          width: doorWidth, height: doorHeight, depth: c.shutter.thickness, handle: true,
          opens: i === 0 ? 'left' : 'right',
        })),
      },
    ],
  };
}
