import type { KitchenBase, Settings } from '../types';
import { backDimension, productContext } from './context';
import { ALL_EDGES, FRONT_EDGE, type ProductLayout } from './part';

/** 1 or 2 doors. Height leaves out the legs and countertop. Two rails take the place of a top. */
export function kitchenBaseLayout(product: KitchenBase, settings: Settings): ProductLayout {
  const c = productContext(product, settings);
  const { rules } = c;
  const aboveBottom = product.height - c.carcass.thickness;
  const doorCount = product.options.doors;

  const doors = {
    height: product.height - 2 * rules.doorGap,
    width: Math.floor((product.width - (doorCount + 1) * rules.doorGap) / doorCount),
    count: doorCount,
  };

  return {
    doors,
    parts: [
      { key: 'side', name: 'Side', board: 'carcass', length: product.height, width: c.carcassDepth, quantity: 2, banded: FRONT_EDGE },
      { key: 'bottom', name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, quantity: 1, banded: FRONT_EDGE },
      // Two parts, because only the front rail has a visible edge to band.
      { key: 'frontRail', name: 'Top rail (front)', board: 'carcass', length: c.innerWidth, width: rules.railWidth, quantity: 1, banded: FRONT_EDGE },
      { key: 'rearRail', name: 'Top rail (rear)', board: 'carcass', length: c.innerWidth, width: rules.railWidth, quantity: 1 },
      { key: 'shelf', name: 'Shelf', board: 'carcass', length: c.innerWidth - rules.shelfClearance, width: c.shelfDepth, quantity: product.options.shelves, grain: c.shelfGrain, banded: FRONT_EDGE },
      // There is no top panel, so only the bottom end of the back sits in a groove.
      { key: 'back', name: 'Back', board: 'back', length: backDimension(rules, aboveBottom, product.height, 1), width: backDimension(rules, c.innerWidth, product.width), quantity: 1 },
      { key: 'door', name: 'Door', board: 'shutter', length: doors.height, width: doors.width, quantity: doors.count, banded: ALL_EDGES },
    ],
  };
}
