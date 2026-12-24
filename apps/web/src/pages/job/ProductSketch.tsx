import { frontView, type Product, type Settings } from '@squarefoot/core';
import { InlineEdit } from '../../components/InlineEdit';
import { LengthField } from '../../components/NumberField';
import { useUnits } from '../../state/useUnits';
import './ProductSketch.css';

/** The largest a product is drawn, in pixels. */
const SIZES = { tiny: { width: 56, height: 48 }, bill: { width: 104, height: 84 }, small: { width: 150, height: 110 }, large: { width: 300, height: 280 } };

/** The front view as shapes in mm, from the top left. For an svg with the size of the product. */
export function SketchShapes({ product, settings }: { product: Product; settings: Settings }) {
  return frontView(product, settings).map(({ part, box, line }, i) =>
    box ? <rect key={i} className={`product-sketch__${part}`} {...box} /> : <line key={i} className={`product-sketch__${part}`} {...line} />);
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
