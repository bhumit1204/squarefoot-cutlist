import { productModel, type ModelPiece, type Place, type Product, type Settings } from '@squarefoot/core';
import { InlineEdit } from '../../components/InlineEdit';
import { LengthField } from '../../components/NumberField';
import { useUnits } from '../../state/useUnits';
import './ProductSketch.css';

/** The largest a product is drawn, in pixels. */
const SIZES = { tiny: { width: 56, height: 48 }, bill: { width: 104, height: 84 }, small: { width: 150, height: 110 }, large: { width: 300, height: 280 } };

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

/** The front view as shapes in mm, from the top left. For an svg with the size of the product. */
export function SketchShapes({ product, settings }: { product: Product; settings: Settings }) {
  const { width, height } = product;
  const { fronts, rods, hidden, open } = drawing(product, settings);
  const box = (p: Pick<Place, 'x' | 'y' | 'width' | 'height'>) => ({ x: p.x, y: height - p.y - p.height, width: p.width, height: p.height });
  const middleLine = (p: Pick<Place, 'x' | 'y' | 'width' | 'height'>) => {
    const [x, y] = [p.x + p.width / 2, height - p.y - p.height / 2];
    return p.width < p.height
      ? { x1: x, x2: x, y1: height - p.y - p.height, y2: height - p.y }
      : { x1: p.x, x2: p.x + p.width, y1: y, y2: y };
  };

  return (
    <>
      <rect className="product-sketch__body" width={width} height={height} />
      {rods.map((rod, i) => <line key={i} className="product-sketch__rod" {...middleLine(rod)} />)}
      {open.map(({ place }, i) => <rect key={i} className="product-sketch__board" {...box(place)} />)}
      {fronts.map(({ place }, i) => (
        <g key={i}>
          <rect className="product-sketch__door" {...box(place)} />
          <line className="product-sketch__handle" {...handleLine(place, height)} />
        </g>
      ))}
      {fronts.filter((p) => isCovered(p, fronts)).map(({ place }, i) => <rect key={i} className="product-sketch__hidden" {...box(place)} />)}
      {hidden.map(({ place }, i) => <line key={i} className="product-sketch__hidden" {...middleLine(place)} />)}
      {fronts.length > 0 && rods.map((rod, i) => <line key={i} className="product-sketch__hidden" {...middleLine(rod)} />)}
    </>
  );
}

function handleLine(place: Place, productHeight: number) {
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

interface SketchProps {
  product: Product;
  settings: Settings;
  /** A product colour class. */
  colour: string;
}

/** The front view, to scale. Its size in the page follows the size of the product. */
export function ProductSketch({ product, settings, colour, size }: SketchProps & { size: keyof typeof SIZES }) {
  const { width, height } = product;
  const { withUnit } = useUnits();
  const box = SIZES[size];
  const scale = Math.min(box.width / width, box.height / height);
  return (
    <svg
      className={`product-sketch ${colour}`} width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`}
      role="img" aria-label={`Front view, ${withUnit(width)} wide and ${withUnit(height)} high`}
    >
      <SketchShapes product={product} settings={settings} />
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
  const { size, withUnit } = useUnits();
  const side = (label: string, props: Side) => (
    <InlineEdit label={`Change ${label}, ${withUnit(props.value)}`} shown={size(props.value)}>
      <LengthField label={`Sketch ${label}`} hideLabel autoFocus {...props} />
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
