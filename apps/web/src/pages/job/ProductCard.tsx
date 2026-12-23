import {
  buildPanels, clearPanelEdits, formatDecimal, hasSplitBack, productProblem, removeProduct, saveProduct,
  setOwnMaterials, sqftHundredths, toCustom, withWidth, type CustomProduct, type Paise, type PanelEdit, type Product,
  type UnplacedPanel, type Wardrobe,
} from '@squarefoot/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DeleteButton } from '../../components/DeleteButton';
import { InlineEdit } from '../../components/InlineEdit';
import { LineIcon } from '../../components/LineIcon';
import { Notice } from '../../components/Notice';
import { NumberField } from '../../components/NumberField';
import { productColour } from '../../components/productColour';
import { RecordSelect } from '../../components/RecordSelect';
import { SelectField } from '../../components/SelectField';
import { SizeChips } from '../../components/SizeChips';
import { Stepper } from '../../components/Stepper';
import { Switch } from '../../components/Switch';
import { TextField } from '../../components/TextField';
import { Toggle } from '../../components/Toggle';
import { Lazy3D } from '../../components/view3d/Lazy3D';
import { rupees } from '../../format';
import { useJob } from '../../state/JobContext';
import { newRecord } from '../../state/records';
import { useSession } from '../../state/SessionContext';
import { useSettings } from '../../state/SettingsContext';
import { useUnits } from '../../state/useUnits';
import { ProductDialog } from '../company/ProductDialog';
import { LayoutBuilder } from './builder/LayoutBuilder';
import { lacksMaterial, MaterialFields } from './MaterialFields';
import './ProductCard.css';
import { EditableSketch } from './ProductSketch';

const WIDTH = { min: 200, max: 6000 };
const HEIGHT = { min: 100, max: 4000 };
const DEPTH = { min: 100, max: 1500 };
const SHELVES = { min: 0, max: 20 };
const TOPS: { value: CustomProduct['options']['top']; label: string }[] = [
  { value: 'between', label: 'Between the sides' },
  { value: 'over', label: 'Over the sides' },
  { value: 'rails', label: 'Rails for a countertop' },
];
type ShelvesOn = NonNullable<Wardrobe['options']['shelvesOn']>;
const BAYS: { value: ShelvesOn; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'middle', label: 'Middle' },
  { value: 'right', label: 'Right' },
];

const FITTINGS = [
  { key: 'rodId', kind: 'rod', label: 'Hanging rod' },
  { key: 'channelId', kind: 'channel', label: 'Drawer channel' },
  { key: 'slidingId', kind: 'sliding', label: 'Sliding door fitting' },
] as const;

/** The middle is only there with 3 doors. */
const shelvesOn = ({ options }: Wardrobe): ShelvesOn =>
  options.shelvesOn === 'middle' && options.doors !== 3 ? 'right' : (options.shelvesOn ?? 'right');

interface Props {
  product: Product;
  /** Just added, so it takes the focus. */
  isNew: boolean;
  /** Before GST, for all units. undefined if there is none yet. */
  price: Paise | undefined;
  /** A new price is being worked out. */
  priceIsOld: boolean;
  /** Its panels that fit on no sheet. */
  unplaced: UnplacedPanel[];
}

export function ProductCard({ product, isNew, price, priceIsOld, unplaced }: Props) {
  const { order, updateOrder } = useJob();
  const presets = useSettings().settings.sizePresets[product.type];
  const settings = order.settingsSnapshot;
  const { hardware } = settings;
  const problem = productProblem(product, settings);

  // The materials aren't in view, but a product with its own may need a new choice.
  const isMissing = (...ids: string[]) => ids.some((id) => !hardware.some((h) => h.id === id));
  const needsChoice =
    (product.ownMaterials && lacksMaterial(product, settings)) ||
    isMissing(product.hingeId, product.handleId, ...(product.type === 'wardrobe' ? [product.options.rodId] : []));
  const [showMore, setShowMore] = useState(false);
  if (needsChoice && !showMore) setShowMore(true);
  const { isOwner } = useSession();
  const [saving, setSaving] = useState(false);
  const [showDepth, setShowDepth] = useState(false);
  const [view, setView] = useState<'front' | '3d'>('front');
  const [isOpen, setIsOpen] = useState(false);
  const units = useUnits();
  const shownIn3D = useMemo(() => [product], [product]);

  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isNew) frame.current?.focus();
  }, [isNew]);

  const save = (next: Product) =>
    updateOrder(saveProduct(order, { ...next, updatedAt: new Date().toISOString() }, newRecord));
  /** For the fields that every product has. */
  const change = (changes: Partial<Omit<Product, 'type' | 'options'>>) =>
    save({ ...product, ...changes } as Product);
  const remove = () => {
    if (window.confirm(`Delete ${product.name} from the job?`)) updateOrder(removeProduct(order, product.id));
  };

  const editLayout = () => {
    if (product.type === 'custom') return;
    const lost = Object.keys(product.panelEdits ?? {}).some((key) => !(key === 'back' && backIsSplit));
    const question = `Turn ${product.name} into a custom unit? You can then drag its shelves, partitions, doors and drawers.` +
      (lost ? ' Changes made in the cut list to its inside parts and doors are undone.' : '');
    if (window.confirm(question)) save(toCustom(product, settings, newRecord));
  };

  // Sizes and quantities typed in the cut list stay as they are when the product changes.
  const backIsSplit = hasSplitBack(product, settings);
  const isFixed = (edit: PanelEdit, key: string) =>
    !edit.removed && !(key === 'back' && backIsSplit) && (edit.length ?? edit.width ?? edit.quantity) !== undefined;
  const fixedCount = Object.entries(product.panelEdits ?? {}).filter(([key, edit]) => isFixed(edit, key)).length;
  const undoFixed = () => {
    const undone = clearPanelEdits(order, product.id, isFixed, newRecord);
    // The back may need splitting again.
    updateOrder(saveProduct(undone, undone.products.find((p) => p.id === product.id)!, newRecord));
  };

  const width = { ...WIDTH, value: product.width, onChange: (value: number) => save(withWidth(product, value)) };
  const height = { ...HEIGHT, value: product.height, onChange: (value: number) => change({ height: value }) };
  const shelves = (value: number, onChange: (shelves: number) => void) => (
    <Stepper label="Shelves" {...SHELVES} value={value} onChange={onChange} />
  );

  return (
    <div ref={frame} className="product-card" tabIndex={-1} role="group" aria-label={product.name}>
      <Card
        title={product.name}
        titleAction={
          <InlineEdit label={`Rename ${product.name}`} shown={<LineIcon name="edit" />}>
            <TextField label="Product name" hideLabel required selectOnMount value={product.name} onChange={(name) => change({ name })} />
          </InlineEdit>
        }
        description={problem ? undefined : summary(product, settings)}
        aside={
          <div className="row">
            {product.ownMaterials && <Badge>Different materials</Badge>}
            <DeleteButton name={product.name} onClick={remove} />
          </div>
        }
      >
        {problem && <div className="product-card__notice"><Notice tone="error">{problem}</Notice></div>}
        {unplaced.length > 0 && (
          <div className="product-card__notice">
            <Notice tone="error">
              {unplaced.map(({ panelId, face, reason }) => (
                <p key={`${panelId} ${face}`}>{order.panels.find((p) => p.id === panelId)?.name}{face && ', sunmica'}: {units.convert(reason)}.</p>
              ))}
            </Notice>
          </div>
        )}
        {fixedCount > 0 && (
          <div className="product-card__notice">
            <Notice tone="warning" action={<Button onClick={undoFixed}>Undo those edits</Button>}>
              {fixedCount === 1 ? '1 part has a size or quantity' : `${fixedCount} parts have sizes or quantities`} typed in the cut list. They won’t follow changes made here.
            </Notice>
          </div>
        )}
        <div className={`product-card__layout${product.type === 'custom' ? ' product-card__layout--custom' : ''}`}>
          <div className="product-card__view">
            <div className="product-card__view-options">
              <Toggle label="View" value={view} options={[{ value: 'front', label: 'Front' }, { value: '3d', label: '3D' }]} onChange={setView} />
              {view === '3d' && <Switch label="Open doors and drawers" checked={isOpen} onChange={setIsOpen} />}
            </div>
            {view === '3d' ? (
              <div className="product-card__3d">
                <Lazy3D products={shownIn3D} settings={settings} open={isOpen} label={`${product.name} in 3D`} />
              </div>
            ) : product.type === 'custom' ? (
              <LayoutBuilder product={product} settings={settings} colour={productColour(order, product.id)} onChange={save} />
            ) : (
              <>
                <EditableSketch product={product} settings={settings} colour={productColour(order, product.id)} width={width} height={height} />
                <div className="product-card__edit-layout"><Button onClick={editLayout}>Change layout by dragging</Button></div>
              </>
            )}
          </div>
          <div className="product-card__choices">
            <p className={`product-card__price${priceIsOld ? ' product-card__price--old' : ''}`}>
              {price === undefined ? '–' : rupees(price)} <span className="product-card__price-note">before GST</span>
            </p>
            {product.fixedPrice && (
              <p className="product-card__fixed">
                Price from the products list. A change to the unit ends it.{' '}
                <button type="button" className="product-card__depth" onClick={() => save(withoutFixedPrice(product))}>Use the calculated price</button>
              </p>
            )}
            <SizeChips label="Width" presets={presets.widths} {...width} />
            <SizeChips label="Height" hint={product.type === 'kitchenBase' || (product.type === 'custom' && product.options.top === 'rails') ? 'Without legs and countertop' : undefined} presets={presets.heights} {...height} />
            {showDepth || !presets.depths.includes(product.depth) ? (
              <SizeChips label="Depth" hint="Including the shutter" presets={presets.depths} {...DEPTH} value={product.depth} onChange={(depth) => change({ depth })} />
            ) : (
              <button type="button" className="product-card__depth" onClick={() => setShowDepth(true)}>Depth {units.withUnit(product.depth)}. Change</button>
            )}
            <div className="product-card__steppers">
              <Stepper label="Quantity" min={1} max={500} typed value={product.quantity} onChange={(quantity) => change({ quantity })} />
              {product.type === 'wardrobe' && (
                <Stepper label="Doors" min={2} max={4} value={product.options.doors ?? 2} onChange={(n) => save({ ...product, options: { ...product.options, doors: n === 2 || n === 3 ? n : 4 } })} />
              )}
              {product.type === 'wardrobe' && shelves(product.options.shelves, (n) => save({ ...product, options: { ...product.options, shelves: n } }))}
              {product.type === 'wardrobe' && (
                <Toggle
                  label="Shelves on the" value={shelvesOn(product)} options={product.options.doors === 3 ? BAYS : BAYS.filter((b) => b.value !== 'middle')}
                  onChange={(side) => save({ ...product, options: { ...product.options, shelvesOn: side } })}
                />
              )}
              {product.type === 'custom' && (
                <SelectField
                  label="Top" value={product.options.top} options={TOPS}
                  onChange={(top) => save({ ...product, options: { ...product.options, top } })}
                />
              )}
              {product.type === 'custom' && (
                <Switch label="Plinth" checked={product.options.plinth} onChange={(plinth) => save({ ...product, options: { ...product.options, plinth } })} />
              )}
              {product.type === 'kitchenBase' && (
                <>
                  <Stepper label="Doors" min={1} max={2} value={product.options.doors} onChange={(n) => save({ ...product, options: { ...product.options, doors: n === 1 ? 1 : 2 } })} />
                  {shelves(product.options.shelves, (n) => save({ ...product, options: { ...product.options, shelves: n } }))}
                </>
              )}
              {product.type === 'tvUnit' && shelves(product.options.openShelves, (n) => save({ ...product, options: { openShelves: n } }))}
            </div>
            <details className="product-card__more" open={showMore} onToggle={(e) => setShowMore(e.currentTarget.open)}>
              <summary className="product-card__more-title">More options</summary>
              <Switch
                label="Use different materials" checked={product.ownMaterials ?? false}
                onChange={(own) => updateOrder(setOwnMaterials(order, product, own, newRecord))}
              />
              {product.ownMaterials && <div className="stack product-card__materials"><MaterialFields value={product} settings={settings} onChange={change} /></div>}
              <div className="form-grid">
                <RecordSelect label="Hinge" records={hardware.filter((h) => h.kind === 'hinge')} value={product.hingeId} onChange={(hingeId) => change({ hingeId })} />
                <RecordSelect label="Handle" records={hardware.filter((h) => h.kind === 'handle')} value={product.handleId} onChange={(handleId) => change({ handleId })} />
                {product.type === 'wardrobe' && (
                  <RecordSelect label="Hanging rod" records={hardware.filter((h) => h.kind === 'rod')} value={product.options.rodId} onChange={(rodId) => save({ ...product, options: { ...product.options, rodId } })} />
                )}
                {product.type === 'custom' && FITTINGS.map(({ key, kind, label }) => {
                  const records = hardware.filter((h) => h.kind === kind);
                  return records.length > 0 && (
                    <RecordSelect key={key} label={label} records={records} value={product.options[key]} onChange={(id) => save({ ...product, options: { ...product.options, [key]: id } })} />
                  );
                })}
                <NumberField label="Rate (₹ per sq.ft.)" hint="For sq.ft. pricing. 0 if not used" decimals={2} min={0} max={1_00_000_00} value={product.sqftRate ?? 0} onChange={(sqftRate) => change({ sqftRate })} />
              </div>
              {isOwner && <div className="product-card__save"><Button disabled={Boolean(problem)} onClick={() => setSaving(true)}>Save to the products list</Button></div>}
            </details>
          </div>
        </div>
      </Card>
      {saving && (
        <ProductDialog
          product={{ ...product, fixedPrice: product.fixedPrice ?? Math.round((price ?? 0) / product.quantity) }}
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  );
}

function withoutFixedPrice(product: Product): Product {
  const { fixedPrice: _, ...rest } = product;
  return rest as Product;
}

function summary(product: Product, settings: Parameters<typeof buildPanels>[1]): string {
  const panels = buildPanels(product, settings, newRecord).reduce((n, p) => n + p.quantity, 0);
  const area = formatDecimal(sqftHundredths(product.width, product.height) * product.quantity, 2);
  return `${panels} panels, ${area} sq.ft. front area`;
}
