import { productModel, type ModelPiece } from './products/build';
import type { Place } from './products/part';
import type { Mm, Product, Settings } from './types';

type Box = Pick<Place, 'x' | 'y' | 'width' | 'height'>;
interface Line { x1: Mm; y1: Mm; x2: Mm; y2: Mm }

/** One shape of the front view, in mm from the top left. It is either a box or a line. */
export type FrontShape =
  | { part: 'body' | 'board' | 'door' | 'hidden'; box: Box; line?: undefined }
  /** Hidden ones are behind a door. */
  | { part: 'rod' | 'handle' | 'hidden'; line: Line; box?: undefined };

/** Around the outside, so not worth drawing through a door. */
const FRAME = ['side', 'top', 'bottom', 'frontRail', 'rearRail', 'plinth'];

const isInside = (x: number, y: number, p: Place) => x > p.x && x < p.x + p.width && y > p.y && y < p.y + p.height;

/** True if a door or drawer front is in front of it, at least at one end. */
function isCovered({ place: p }: ModelPiece, fronts: ModelPiece[]): boolean {
  const middle = { x: p.x + p.width / 2, y: p.y + p.height / 2 };
  const ends = p.width < p.height
    ? [[p.x, middle.y], [p.x + p.width, middle.y]] as const
    : [[middle.x, p.y], [middle.x, p.y + p.height]] as const;
  return fronts.some(({ place: f }) => f.z >= p.z + p.depth && ends.some(([x, y]) => isInside(x, y, f)));
}

function drawing(product: Product, settings: Settings) {
  try {
    const { pieces, rods } = productModel(product, settings);
    const fronts = pieces.filter((p) => p.board === 'shutter').sort((a, b) => a.place.z - b.place.z);
    // The sides and ends of drawer boxes are behind their fronts.
    const boards = pieces.filter((p) => p.board === 'carcass' && !p.place.opens);
    const hidden = boards.filter((p) => isCovered(p, fronts));
    return {
      fronts, rods, hidden: hidden.filter((p) => !FRAME.includes(p.partKey.split('#')[0]!)),
      open: boards.filter((p) => !hidden.includes(p)),
    };
  } catch {
    // It can't be made as entered. The card says why.
    return { fronts: [], rods: [], hidden: [], open: [] };
  }
}

function handleLine(place: Place, productHeight: number): Line {
  const { x, y, width, height, opens } = place;
  const middle = productHeight - y - height / 2;
  if (opens === 'pull') {
    const half = Math.min(80, width * 0.15);
    return { x1: x + width / 2 - half, x2: x + width / 2 + half, y1: middle, y2: middle };
  }
  const half = Math.min(80, height * 0.15);
  // Away from the hinge. The last of the sliding doors has it on the right.
  const onRight = opens === 'left' || (typeof opens === 'object' && opens.slide < 0);
  const at = x + width * (onRight ? 0.92 : 0.08);
  return { x1: at, x2: at, y1: middle - half, y2: middle + half };
}

/** A product from the front with its doors closed, in the order to draw it. For the screen and the PDF. */
export function frontView(product: Product, settings: Settings): FrontShape[] {
  const { width, height } = product;
  const { fronts, rods, hidden, open } = drawing(product, settings);
  const box = (p: Box): Box => ({ x: p.x, y: height - p.y - p.height, width: p.width, height: p.height });
  const middleLine = (p: Box): Line => {
    const [x, y] = [p.x + p.width / 2, height - p.y - p.height / 2];
    return p.width < p.height
      ? { x1: x, x2: x, y1: height - p.y - p.height, y2: height - p.y }
      : { x1: p.x, x2: p.x + p.width, y1: y, y2: y };
  };
  return [
    { part: 'body', box: { x: 0, y: 0, width, height } },
    ...rods.map((rod) => ({ part: 'rod' as const, line: middleLine(rod) })),
    ...open.map(({ place }) => ({ part: 'board' as const, box: box(place) })),
    ...fronts.flatMap(({ place }) => [{ part: 'door' as const, box: box(place) }, { part: 'handle' as const, line: handleLine(place, height) }]),
    ...fronts.filter((p) => isCovered(p, fronts)).map(({ place }) => ({ part: 'hidden' as const, box: box(place) })),
    ...hidden.map(({ place }) => ({ part: 'hidden' as const, line: middleLine(place) })),
    ...(fronts.length > 0 ? rods.map((rod) => ({ part: 'hidden' as const, line: middleLine(rod) })) : []),
  ];
}
