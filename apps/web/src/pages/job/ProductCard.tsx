import {
  buildPanels, clearPanelEdits, formatDecimal, productProblem, putProduct, removeProduct, sqftHundredths,
  type PanelEdit, type Product,
} from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DeleteButton } from '../../components/DeleteButton';
import { Notice } from '../../components/Notice';
import { NumberField } from '../../components/NumberField';
import { productColour } from '../../components/productColour';
import { RecordSelect } from '../../components/RecordSelect';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useJob } from '../../state/JobContext';
import { newRecord } from '../../state/records';
import './ProductCard.css';
import { ProductSketch } from './ProductSketch';

const SHELVES = { min: 0, max: 20 };
const DOORS = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
];

const HEIGHT_HINT: Partial<Record<Product['type'], string>> = {
  kitchenBase: 'Without legs and countertop',
};

export function ProductCard({ product, isNew }: { product: Product; isNew: boolean }) {
  const { order, updateOrder } = useJob();
  const settings = order.settingsSnapshot;
  const { materials, edgeBands, hardware } = settings;
  const problem = productProblem(product, settings);

  // Open while something under More options was deleted in Settings and needs a new choice.
  const [showMore, setShowMore] = useState(false);
  const isMissing = (list: { id: string }[], ...ids: string[]) => ids.some((id) => !list.some((x) => x.id === id));
  const needsChoice =
    isMissing(materials, product.carcassMaterialId, product.shutterMaterialId, product.backMaterialId) ||
    isMissing(edgeBands, product.carcassEdgeBandId, product.shutterEdgeBandId) ||
    isMissing(hardware, product.hingeId, product.handleId, ...(product.type === 'wardrobe' ? [product.options.rodId] : []));
  if (needsChoice && !showMore) setShowMore(true);

  const save = (next: Product) =>
    updateOrder(putProduct(order, { ...next, updatedAt: new Date().toISOString() }, newRecord));
  /** For the fields that every product has. */
  const change = (changes: Partial<Omit<Product, 'type' | 'options'>>) =>
    save({ ...product, ...changes } as Product);
  const remove = () => {
    if (window.confirm(`Delete ${product.name} from the job?`)) updateOrder(removeProduct(order, product.id));
  };

  // Sizes and quantities typed in the cut list stay as they are when the product changes.
  const isFixed = (edit: PanelEdit) =>
    !edit.removed && (edit.length ?? edit.width ?? edit.quantity) !== undefined;
  const fixedCount = Object.values(product.panelEdits ?? {}).filter(isFixed).length;

  return (
    <Card
      title={product.name}
      description={problem ? undefined : summary(product, settings)}
      aside={<DeleteButton name={product.name} onClick={remove} />}
    >
      {problem && (
        <div className="product-card__notice">
          <Notice tone="error">{problem}</Notice>
        </div>
      )}
      {fixedCount > 0 && (
        <div className="product-card__notice">
          <Notice
            tone="warning"
            action={<Button onClick={() => updateOrder(clearPanelEdits(order, product.id, isFixed, newRecord))}>Undo those edits</Button>}
          >
            {fixedCount === 1 ? '1 part has a size or quantity' : `${fixedCount} parts have sizes or quantities`} typed in the cut list. They won’t follow changes made here.
          </Notice>
        </div>
      )}
      <div className="product-card__layout">
        <ProductSketch product={product} settings={settings} colour={productColour(order, product.id)} />
        <div>
          <div className="product-card__fields">
            <TextField label="Name" required selectOnMount={isNew} value={product.name} onChange={(name) => change({ name })} />
            <NumberField label="Width (mm)" min={200} max={6000} value={product.width} onChange={(width) => change({ width })} />
            <NumberField label="Height (mm)" hint={HEIGHT_HINT[product.type]} min={100} max={4000} value={product.height} onChange={(height) => change({ height })} />
            <NumberField label="Depth (mm)" hint="Including the shutter" min={100} max={1500} value={product.depth} onChange={(depth) => change({ depth })} />
            <NumberField label="Quantity" min={1} max={500} value={product.quantity} onChange={(quantity) => change({ quantity })} />
            {product.type === 'wardrobe' && (
              <NumberField label="Shelves" hint="As well as the loft shelf" {...SHELVES} value={product.options.shelves} onChange={(shelves) => save({ ...product, options: { ...product.options, shelves } })} />
            )}
            {product.type === 'kitchenBase' && (
              <>
                <SelectField label="Doors" options={DOORS} value={product.options.doors === 1 ? '1' : '2'} onChange={(doors) => save({ ...product, options: { ...product.options, doors: doors === '1' ? 1 : 2 } })} />
                <NumberField label="Shelves" {...SHELVES} value={product.options.shelves} onChange={(shelves) => save({ ...product, options: { ...product.options, shelves } })} />
              </>
            )}
            {product.type === 'tvUnit' && (
              <NumberField label="Shelves" hint="In the open middle" {...SHELVES} value={product.options.openShelves} onChange={(openShelves) => save({ ...product, options: { openShelves } })} />
            )}
          </div>
          <details className="product-card__more" open={showMore} onToggle={(e) => setShowMore(e.currentTarget.open)}>
            <summary className="product-card__more-title">More options</summary>
            <div className="form-grid">
              <RecordSelect label="Carcass material" records={materials} value={product.carcassMaterialId} onChange={(carcassMaterialId) => change({ carcassMaterialId })} />
              <RecordSelect label="Shutter material" records={materials} value={product.shutterMaterialId} onChange={(shutterMaterialId) => change({ shutterMaterialId })} />
              <RecordSelect label="Back material" records={materials} value={product.backMaterialId} onChange={(backMaterialId) => change({ backMaterialId })} />
              <RecordSelect label="Carcass edge band" records={edgeBands} value={product.carcassEdgeBandId} onChange={(carcassEdgeBandId) => change({ carcassEdgeBandId })} />
              <RecordSelect label="Shutter edge band" records={edgeBands} value={product.shutterEdgeBandId} onChange={(shutterEdgeBandId) => change({ shutterEdgeBandId })} />
              <RecordSelect label="Hinge" records={hardware.filter((h) => h.kind === 'hinge')} value={product.hingeId} onChange={(hingeId) => change({ hingeId })} />
              <RecordSelect label="Handle" records={hardware.filter((h) => h.kind === 'handle')} value={product.handleId} onChange={(handleId) => change({ handleId })} />
              {product.type === 'wardrobe' && (
                <RecordSelect label="Hanging rod" records={hardware.filter((h) => h.kind === 'rod')} value={product.options.rodId} onChange={(rodId) => save({ ...product, options: { ...product.options, rodId } })} />
              )}
              <NumberField label="Rate (₹ per sq.ft.)" hint="For sq.ft. pricing. 0 if not used" decimals={2} min={0} max={1_00_000_00} value={product.sqftRate ?? 0} onChange={(sqftRate) => change({ sqftRate })} />
            </div>
          </details>
        </div>
      </div>
    </Card>
  );
}

function summary(product: Product, settings: Parameters<typeof buildPanels>[1]): string {
  const panels = buildPanels(product, settings, newRecord).reduce((n, p) => n + p.quantity, 0);
  const area = formatDecimal(sqftHundredths(product.width, product.height) * product.quantity, 2);
  return `${panels} panels, ${area} sq.ft. front area`;
}
