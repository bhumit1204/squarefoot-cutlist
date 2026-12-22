import type { Product, Settings } from '@squarefoot/core';
import './ProductSketch.css';

/** The largest the product is drawn. */
const BOX = { width: 176, height: 140 };
/** Room beside and below it for the two dimensions. */
const VIEW = { width: 200, belowProduct: 20 };

interface Rect { x: number; y: number; width: number; height: number }
interface Line { x1: number; y1: number; x2: number; y2: number }
interface Drawing {
  /** Board edges that can be seen from the front. */
  boards: Rect[];
  doors: (Rect & { handle: 'left' | 'right' })[];
  /** Behind the doors, so drawn dashed. */
  hidden: Line[];
  /** In an open bay. */
  shelves: Line[];
}

const across = (x1: number, x2: number, y: number): Line => ({ x1, x2, y1: y, y2: y });

/** Heights that divide the space from `top` to `bottom` evenly. */
const spread = (count: number, top: number, bottom: number) =>
  Array.from({ length: count }, (_, i) => top + ((bottom - top) * (i + 1)) / (count + 1));

/** The front view in mm, from the top left. A picture only: the cut list has the exact sizes. */
function draw(product: Product, settings: Settings): Drawing {
  const { width, height } = product;
  const { doorGap, plinthHeight } = settings.rules;
  const t = settings.materials.find((m) => m.id === product.carcassMaterialId)?.thickness ?? 18;
  /** `count` doors side by side, with handles where they meet. */
  const doorsIn = (x: number, y: number, w: number, h: number, count: number): Drawing['doors'] => {
    const each = (w - (count + 1) * doorGap) / count;
    return Array.from({ length: count }, (_, i) => ({
      x: x + doorGap + i * (each + doorGap), y: y + doorGap, width: each, height: h - 2 * doorGap,
      handle: i === 0 ? 'right' : 'left',
    }));
  };

  switch (product.type) {
    case 'wardrobe': {
      const bottom = height - plinthHeight;
      const middle = width / 2;
      const loft = Math.min(350, bottom * 0.2);
      return {
        boards: [{ x: 0, y: bottom, width, height: plinthHeight }],
        doors: doorsIn(0, 0, width, bottom, 2),
        hidden: [
          { x1: middle, x2: middle, y1: t, y2: bottom - t },
          across(t, middle, loft),
          // The hanging rod
          across(t, middle, loft + Math.min(80, bottom * 0.05)),
          ...spread(product.options.shelves, t, bottom - t).map((y) => across(middle, width - t, y)),
        ],
        shelves: [],
      };
    }
    case 'kitchenBase':
      return {
        boards: [],
        doors: doorsIn(0, 0, width, height, product.options.doors),
        hidden: spread(product.options.shelves, 0, height - t).map((y) => across(t, width - t, y)),
        shelves: [],
      };
    case 'tvUnit': {
      const bay = (width - 4 * t) / 3;
      const side = bay + 2 * t;
      return {
        boards: [
          { x: 0, y: 0, width, height: t },
          { x: side, y: height - t, width: width - 2 * side, height: t },
        ],
        doors: [
          ...doorsIn(0, t, side, height - t, 1),
          ...doorsIn(width - side, t, side, height - t, 1).map((door) => ({ ...door, handle: 'left' as const })),
        ],
        hidden: [],
        shelves: spread(product.options.openShelves, t, height - t).map((y) => across(side, width - side, y)),
      };
    }
  }
}

/** A small front view that follows the sizes. `colour` is a product colour class. */
export function ProductSketch({ product, settings, colour }: { product: Product; settings: Settings; colour: string }) {
  const { width, height } = product;
  const scale = Math.min(BOX.width / width, BOX.height / height);
  const left = (BOX.width - width * scale) / 2;
  const viewHeight = height * scale + VIEW.belowProduct;
  const { boards, doors, hidden, shelves } = draw(product, settings);
  // Sizes that can't be made could give a door less than nothing.
  const box = (r: Rect) => ({ x: r.x, y: r.y, width: Math.max(0, r.width), height: Math.max(0, r.height) });

  return (
    <svg className={`product-sketch ${colour}`} viewBox={`0 0 ${VIEW.width} ${viewHeight}`} role="img" aria-label={`Front view, ${width} mm wide and ${height} mm high`}>
      <g transform={`translate(${left + 1} 1) scale(${scale})`}>
        <rect className="product-sketch__body" width={width} height={height} />
        {boards.map((r, i) => <rect key={i} className="product-sketch__board" {...box(r)} />)}
        {shelves.map((line, i) => <line key={i} className="product-sketch__shelf" {...line} />)}
        {doors.map(({ handle, ...r }, i) => {
          const x = handle === 'left' ? r.x + r.width * 0.08 : r.x + r.width * 0.92;
          const y = r.y + r.height / 2;
          const half = Math.min(80, r.height * 0.15);
          return (
            <g key={i}>
              <rect className="product-sketch__door" {...box(r)} />
              <line className="product-sketch__handle" x1={x} x2={x} y1={y - half} y2={y + half} />
            </g>
          );
        })}
        {hidden.map((line, i) => <line key={i} className="product-sketch__hidden" {...line} />)}
      </g>
      <text className="product-sketch__size" x={left + (width * scale) / 2} y={viewHeight - 4}>{width}</text>
      <text className="product-sketch__size" transform={`translate(${left + width * scale + 14} ${(height * scale) / 2}) rotate(-90)`}>{height}</text>
    </svg>
  );
}
