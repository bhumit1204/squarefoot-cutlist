import { createProduct, withWidth, type Product } from '@squarefoot/core';
import { Chip } from '../../components/Chip';
import { useJob } from '../../state/JobContext';
import { useUnits } from '../../state/useUnits';
import { newRecord } from '../../state/records';
import { useSettings } from '../../state/SettingsContext';
import './ProductGallery.css';
import { ProductSketch } from './ProductSketch';

const TYPES: { type: Product['type']; name: string }[] = [
  { type: 'wardrobe', name: 'Wardrobe' },
  { type: 'kitchenBase', name: 'Kitchen base' },
  { type: 'tvUnit', name: 'TV unit' },
  { type: 'custom', name: 'Custom unit' },
];

/** One tap adds a product: the picture with the sizes used last, or a width below it. */
export function ProductGallery({ onAdd }: { onAdd: (product: Product) => void }) {
  const { order, remembered } = useJob();
  const { size, sizesWithUnit, withUnit } = useUnits();
  const { sizePresets } = useSettings().settings;
  const { products, materials, settingsSnapshot: settings } = order;

  return (
    <ul className="product-gallery">
      {TYPES.map(({ type, name }, i) => {
        const make = () => createProduct(type, products, settings, newRecord, { materials, remembered });
        const preview = make();
        return (
          <li key={type} className="product-gallery__card">
            <button
              type="button" className="product-gallery__add" data-enter-stop
              aria-label={`Add ${name}, ${sizesWithUnit(preview.width, preview.height)}`} onClick={() => onAdd(make())}
            >
              <span className="product-gallery__sketch">
                <ProductSketch product={preview} settings={settings} colour={`product-colour--${i + 1}`} size="small" />
              </span>
              <span className="product-gallery__name">{name}</span>
              {type === 'custom' && <span className="product-gallery__size">Drag shelves, doors and drawers into it</span>}
              <span className="product-gallery__size">{sizesWithUnit(preview.width, preview.height, preview.depth)}</span>
            </button>
            <div className="product-gallery__widths" role="group" aria-label={`Add ${name} by width`}>
              {sizePresets[type].widths.map((width) => (
                <Chip key={width} aria-label={`Add ${name}, ${withUnit(width)} wide`} onClick={() => onAdd(withWidth(make(), width))}>
                  {size(width)}
                </Chip>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
