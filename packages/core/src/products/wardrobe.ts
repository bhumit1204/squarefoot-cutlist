import type { Settings, Wardrobe } from '../types';
import { backDimension, backPlace, productContext } from './context';
import { ALL_EDGES, FRONT_EDGE, rodAt, spread, type ProductLayout } from './part';

/** Height above the loft shelf. It isn't in the cut list, so it only matters in the drawings. */
const LOFT = 350;

/** The bay with the shelves, counted from the left. */
export function shelfBayIndex({ options }: Wardrobe): number {
  const bays = options.doors === 3 ? 3 : 2;
  if (options.shelvesOn === 'left') return 0;
  return options.shelvesOn === 'middle' && bays === 3 ? 1 : bays - 1;
}

/**
 * Hanging bays with a loft shelf and rod, and a bay of shelves on the right unless chosen otherwise.
 * Every door needs a side or a partition to hang on. With 2 doors each has its own bay, and with
 * 4 each bay has a pair. With 3 there are three bays, two of them for hanging.
 */
export function wardrobeLayout(product: Wardrobe, settings: Settings): ProductLayout {
  const c = productContext(product, settings);
  const { rules } = c;
  const t = c.carcass.thickness;
  const aboveFloor = product.height - rules.plinthHeight;
  const innerHeight = aboveFloor - 2 * t;
  const innerY = rules.plinthHeight + t;
  const innerTop = innerY + innerHeight;

  const doorCount = product.options.doors ?? 2;
  const hangingBays = doorCount === 3 ? 2 : 1;
  // One partition after each hanging bay.
  const baySpace = c.innerWidth - hangingBays * t;
  // If the space doesn't divide exactly, the shelf bay gets the extra mm.
  const hangingBay = Math.floor(baySpace / (hangingBays + 1));
  const shelfBay = baySpace - hangingBays * hangingBay;

  const shelfIndex = shelfBayIndex(product);
  let x = t;
  const bays = Array.from({ length: hangingBays + 1 }, (_, i) => {
    const bay = { x, shelves: i === shelfIndex };
    x += (bay.shelves ? shelfBay : hangingBay) + t;
    return bay;
  });
  const hanging = bays.filter((bay) => !bay.shelves);
  const shelfX = bays[shelfIndex]!.x;

  const doorHeight = aboveFloor - 2 * rules.doorGap;
  const doorWidth = Math.floor((product.width - (doorCount + 1) * rules.doorGap) / doorCount);
  const loftY = innerTop - Math.min(LOFT, Math.round(innerHeight * 0.2)) - t;
  const backHeight = backDimension(rules, innerHeight, aboveFloor);
  const backWidth = backDimension(rules, c.innerWidth, product.width);
  const clearance = rules.shelfClearance;

  const across = (y: number) => ({ x: t, y, z: c.carcassZ, width: c.innerWidth, height: t, depth: c.carcassDepth });
  const upright = (left: number) => ({ x: left, y: 0, z: c.carcassZ, width: t, height: product.height, depth: c.carcassDepth });
  const shelfAt = (left: number, width: number) => (y: number) => ({
    x: left + clearance / 2, y, z: c.usableZ, width: width - clearance, height: t, depth: c.shelfDepth,
  });

  return {
    hinged: [{ height: doorHeight, count: doorCount }],
    handles: doorCount,
    rods: hanging.map((bay) => rodAt(bay.x, hangingBay, loftY, c.usableZ, c.usableDepth)),
    hardware: [{ hardwareId: product.options.rodId, quantity: hangingBays, length: hangingBay }],
    parts: [
      { key: 'side', name: 'Side', board: 'carcass', length: product.height, width: c.carcassDepth, places: [upright(0), upright(product.width - t)], banded: FRONT_EDGE },
      { key: 'top', name: 'Top', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, places: [across(innerTop)], banded: FRONT_EDGE },
      { key: 'bottom', name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, places: [across(rules.plinthHeight)], banded: FRONT_EDGE },
      { key: 'partition', name: 'Partition', board: 'carcass', length: innerHeight, width: c.usableDepth, places: bays.slice(1).map((bay) => ({ x: bay.x - t, y: innerY, z: c.usableZ, width: t, height: innerHeight, depth: c.usableDepth })), banded: FRONT_EDGE },
      { key: 'loftShelf', name: 'Loft shelf', board: 'carcass', length: hangingBay - clearance, width: c.shelfDepth, places: hanging.map((bay) => shelfAt(bay.x, hangingBay)(loftY)), grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'shelf', name: 'Shelf', board: 'carcass', length: shelfBay - clearance, width: c.shelfDepth, places: spread(product.options.shelves, innerY, innerHeight, t).map(shelfAt(shelfX, shelfBay)), grain: c.shelfGrain, banded: FRONT_EDGE },
      { key: 'plinth', name: 'Plinth', board: 'carcass', length: c.innerWidth, width: rules.plinthHeight, places: rules.plinthHeight > 0 ? [{ x: t, y: 0, z: c.frontZ - t, width: c.innerWidth, height: rules.plinthHeight, depth: t }] : [] },
      { key: 'back', name: 'Back', board: 'back', length: backHeight, width: backWidth, places: [backPlace(c, product.width, backWidth, backHeight, innerY, rules.plinthHeight)] },
      {
        key: 'door', name: 'Door', board: 'shutter', length: doorHeight, width: doorWidth, banded: ALL_EDGES,
        places: Array.from({ length: doorCount }, (_, i) => ({
          x: rules.doorGap + i * (doorWidth + rules.doorGap), y: rules.plinthHeight + rules.doorGap, z: c.frontZ,
          width: doorWidth, height: doorHeight, depth: c.shutter.thickness, handle: true,
          // In pairs, and an odd one at the end opens the same way as the one before it.
          opens: i % 2 === 0 && i < doorCount - 1 ? 'left' : 'right',
        })),
      },
    ],
  };
}
