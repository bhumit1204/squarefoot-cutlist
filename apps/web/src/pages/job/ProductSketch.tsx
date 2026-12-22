import type { Product, Settings } from '@squarefoot/core';
import { InlineEdit } from '../../components/InlineEdit';
import { NumberField } from '../../components/NumberField';
import './ProductSketch.css';

/** The largest a product is drawn, in pixels. */
const SIZES = { small: { width: 150, height: 110 }, large: { width: 300, height: 280 } };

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
      // In pairs, and an odd one at the end opens the same way as the one before it.
      handle: i % 2 === 0 && (count === 1 || i < count - 1) ? 'right' : 'left',
    }));
  };

  switch (product.type) {
    case 'wardrobe': {
      const bottom = height - plinthHeight;
      const doors = product.options.doors ?? 2;
      // As in the cut list, 3 doors have two hanging bays, others one.
      const bays = doors === 3 ? 3 : 2;
      const partitions = Array.from({ length: bays - 1 }, (_, i) => ((i + 1) * width) / bays);
      const shelvesFrom = partitions.at(-1)!;
      const loft = Math.min(350, bottom * 0.2);
      return {
        boards: [{ x: 0, y: bottom, width, height: plinthHeight }],
        doors: doorsIn(0, 0, width, bottom, doors),
        hidden: [
          ...partitions.map((x) => ({ x1: x, x2: x, y1: t, y2: bottom - t })),
          across(t, shelvesFrom, loft),
          // The hanging rods
          across(t, shelvesFrom, loft + Math.min(80, bottom * 0.05)),
          ...spread(product.options.shelves, t, bottom - t).map((y) => across(shelvesFrom, width - t, y)),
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

interface SketchProps {
  product: Product;
  settings: Settings;
  /** A product colour class. */
  colour: string;
}

/** The front view, to scale. Its size in the page follows the size of the product. */
export function ProductSketch({ product, settings, colour, size }: SketchProps & { size: keyof typeof SIZES }) {
  const { width, height } = product;
  const box = SIZES[size];
  const scale = Math.min(box.width / width, box.height / height);
  const { boards, doors, hidden, shelves } = draw(product, settings);
  // Sizes that can't be made could give a door less than nothing.
  const visible = (r: Rect) => ({ x: r.x, y: r.y, width: Math.max(0, r.width), height: Math.max(0, r.height) });

  return (
    <svg
      className={`product-sketch ${colour}`} width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`}
      role="img" aria-label={`Front view, ${width} mm wide and ${height} mm high`}
    >
      <rect className="product-sketch__body" width={width} height={height} />
      {boards.map((r, i) => <rect key={i} className="product-sketch__board" {...visible(r)} />)}
      {shelves.map((line, i) => <line key={i} className="product-sketch__shelf" {...line} />)}
      {doors.map(({ handle, ...r }, i) => {
        const x = handle === 'left' ? r.x + r.width * 0.08 : r.x + r.width * 0.92;
        const y = r.y + r.height / 2;
        const half = Math.min(80, r.height * 0.15);
        return (
          <g key={i}>
            <rect className="product-sketch__door" {...visible(r)} />
            <line className="product-sketch__handle" x1={x} x2={x} y1={y - half} y2={y + half} />
          </g>
        );
      })}
      {hidden.map((line, i) => <line key={i} className="product-sketch__hidden" {...line} />)}
    </svg>
  );
}

interface Side {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** The front view with its two sizes, which can be clicked and typed over. */
export function EditableSketch({ width, height, ...sketch }: SketchProps & { width: Side; height: Side }) {
  const side = (label: string, props: Side) => (
    <InlineEdit label={`Change ${label}, ${props.value} mm`} shown={props.value}>
      <NumberField label={`Sketch ${label} (mm)`} hideLabel autoFocus {...props} />
    </InlineEdit>
  );
  return (
    <div className="editable-sketch">
      <ProductSketch {...sketch} size="large" />
      <div className="editable-sketch__height">{side('height', height)}</div>
      <div className="editable-sketch__width">{side('width', width)}</div>
    </div>
  );
}
