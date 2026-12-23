import { createProduct, fromCatalogue, withWidth, type Product } from '@squarefoot/core';
import { useState } from 'react';
import { Chip } from '../../components/Chip';
import { TextField } from '../../components/TextField';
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
  const { order, remembered, catalogue } = useJob();
  const { size, sizesWithUnit, withUnit } = useUnits();
  const { sizePresets } = useSettings().settings;
  const { products, materials, settingsSnapshot: settings } = order;

  return (
    <>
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
      {catalogue.length > 0 && <FromList onAdd={onAdd} />}
    </>
  );
}

const SHOWN = 8;

/** Standard products, by name or code. A scanner types the code and presses Enter. */
function FromList({ onAdd }: { onAdd: (product: Product) => void }) {
  const { catalogue, order } = useJob();
  const { sizesWithUnit } = useUnits();
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const matches = catalogue.filter(({ code, product }) => `${code} ${product.name}`.toLowerCase().includes(wanted));
  const exact = matches.find(({ code }) => code.toLowerCase() === wanted) ?? (matches.length === 1 ? matches[0] : undefined);

  return (
    <div
      className="product-gallery__list"
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || !wanted || !(event.target as HTMLElement).matches('input')) return;
        event.preventDefault();
        if (exact) onAdd(fromCatalogue(exact, order, newRecord));
      }}
    >
      <h3>From the products list</h3>
      <TextField label="Find or scan a product" value={search} onChange={setSearch} />
      {matches.length === 0 && <p className="product-gallery__size">No product has this name or code.</p>}
      <ul className="product-gallery__items">
        {matches.slice(0, SHOWN).map((item) => (
          <li key={item.id}>
            <button type="button" className="product-gallery__item" onClick={() => onAdd(fromCatalogue(item, order, newRecord))}>
              <span className="product-gallery__name">{item.product.name}</span>
              <span className="product-gallery__size">{item.code}, {sizesWithUnit(item.product.width, item.product.height, item.product.depth)}</span>
            </button>
          </li>
        ))}
      </ul>
      {matches.length > SHOWN && <p className="product-gallery__size">{matches.length - SHOWN} more. Type a name or code to find them.</p>}
    </div>
  );
}
