import type { Settings, Wardrobe } from '../types';
import { backDimension, productContext } from './context';
import { ALL_EDGES, FRONT_EDGE, type ProductLayout } from './part';

/** 2 doors, a hanging bay with a loft shelf and rod, and a bay of shelves. */
export function wardrobeLayout(product: Wardrobe, settings: Settings): ProductLayout {
  const c = productContext(product, settings);
  const { rules } = c;
  const t = c.carcass.thickness;
  const aboveFloor = product.height - rules.plinthHeight;
  const innerHeight = aboveFloor - 2 * t;

  // If the space doesn't halve exactly, the shelf bay gets the extra mm.
  const hangingBay = Math.floor((c.innerWidth - t) / 2);
  const shelfBay = c.innerWidth - t - hangingBay;

  const doors = {
    height: aboveFloor - 2 * rules.doorGap,
    width: Math.floor((product.width - 3 * rules.doorGap) / 2),
    count: 2,
  };

  return {
    doors,
    rod: { hardwareId: product.options.rodId, length: hangingBay },
    parts: [
      { key: 'side', name: 'Side', board: 'carcass', length: product.height, width: c.carcassDepth, quantity: 2, banded: FRONT_EDGE },
      { key: 'top', name: 'Top', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, quantity: 1, banded: FRONT_EDGE },
      { key: 'bottom', name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, quantity: 1, banded: FRONT_EDGE },
      { key: 'partition', name: 'Partition', board: 'carcass', length: innerHeight, width: c.usableDepth, quantity: 1, banded: FRONT_EDGE },
      { key: 'loftShelf', name: 'Loft shelf', board: 'carcass', length: hangingBay - rules.shelfClearance, width: c.shelfDepth, quantity: 1, grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'shelf', name: 'Shelf', board: 'carcass', length: shelfBay - rules.shelfClearance, width: c.shelfDepth, quantity: product.options.shelves, grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'plinth', name: 'Plinth', board: 'carcass', length: c.innerWidth, width: rules.plinthHeight, quantity: rules.plinthHeight > 0 ? 1 : 0 },
      { key: 'back', name: 'Back', board: 'back', length: backDimension(rules, innerHeight, aboveFloor), width: backDimension(rules, c.innerWidth, product.width), quantity: 1 },
      { key: 'door', name: 'Door', board: 'shutter', length: doors.height, width: doors.width, quantity: doors.count, banded: ALL_EDGES },
    ],
  };
}
