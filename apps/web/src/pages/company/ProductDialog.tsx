import {
  availableMaterials, createProduct, pickMaterials, priceWithGst, productProblem, suggestCode, withWidth, type CatalogueItem, type MaterialSet, type Product,
  type Settings,
} from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { Field } from '../../components/Field';
import { LengthField, NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { wholeRupees } from '../../format';
import { api } from '../../state/api';
import { useJob } from '../../state/JobContext';
import { newRecord } from '../../state/records';
import { useSettings } from '../../state/SettingsContext';
import { useAction } from '../../state/useAction';

/** For the products list, where a number after the name means nothing. */
export function newProduct(type: Product['type'], materials: MaterialSet, settings: Settings): Product {
  const product = createProduct(type, [], settings, newRecord, { materials: availableMaterials(materials, settings) });
  return { ...product, name: TYPES.find((t) => t.value === type)!.label };
}

const TYPES: { value: Product['type']; label: string }[] = [
  { value: 'wardrobe', label: 'Wardrobe' },
  { value: 'kitchenBase', label: 'Kitchen base' },
  { value: 'tvUnit', label: 'TV unit' },
  { value: 'custom', label: 'Custom unit' },
];

interface Props {
  /** For a new item, what to start from. */
  product: Product;
  /** The one to change. A new one is made without it. */
  item?: CatalogueItem | undefined;
  canChangeType?: boolean;
  onClose: () => void;
}

/** Adds or changes a product in the products list. */
export function ProductDialog({ product: start, item, canChangeType, onClose }: Props) {
  const { catalogue, update } = useJob();
  const { settings } = useSettings();
  const [product, setProduct] = useState<Product>({ ...start, quantity: 1 });
  const taken = catalogue.filter((other) => other.id !== item?.id).map((other) => other.code);
  /** null until it is typed. Until then it follows the size. */
  const [typedCode, setTypedCode] = useState<string | null>(item?.code ?? null);
  const code = typedCode ?? suggestCode(product, taken);
  const { busy, error, run } = useAction();

  const problem = productProblem(product, settings);
  const change = (changes: Partial<Pick<Product, 'name' | 'height' | 'depth' | 'fixedPrice'>>) => setProduct({ ...product, ...changes } as Product);
  const setType = (type: Product['type']) => setProduct(newProduct(type, pickMaterials(product), settings));

  const save = () => run(async () => {
    const { fixedPrice, ...rest } = product;
    const saved: CatalogueItem = {
      ...(item ?? newRecord()), updatedAt: new Date().toISOString(), code, product: { ...rest, ...(fixedPrice && { fixedPrice }) } as Product,
    };
    await api('PUT', `/catalogue/${saved.id}`, saved);
    update({
      catalogue: [...catalogue.filter((other) => other.id !== saved.id), saved].sort((a, b) => a.code.localeCompare(b.code)),
    });
    onClose();
  });

  return (
    <Dialog
      title={item ? `Change ${item.product.name}` : 'Add to the products list'} onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || Boolean(problem) || !code} onClick={save}>{item ? 'Save' : 'Add product'}</Button>
        </>
      }
    >
      <div className="form-grid" key={product.type}>
        {canChangeType && <SelectField label="Kind" options={TYPES} value={product.type} onChange={setType} />}
        <TextField label="Name" required selectOnMount={!canChangeType} value={product.name} onChange={(name) => change({ name })} />
        <LengthField label="Width" min={200} max={6000} value={product.width} onChange={(width) => setProduct(withWidth(product, width))} />
        <LengthField label="Height" min={100} max={4000} value={product.height} onChange={(height) => change({ height })} />
        <LengthField label="Depth" min={100} max={1500} value={product.depth} onChange={(depth) => change({ depth })} />
        <NumberField
          label="Price of one, before GST (₹)" decimals={2} min={0} max={1_00_00_000_00} value={product.fixedPrice ?? 0}
          hint={product.fixedPrice ? `${wholeRupees(priceWithGst(product.fixedPrice, settings.gst))} with GST` : '0 to work it out from the cost in each job'}
          onChange={(fixedPrice) => change({ fixedPrice })}
        />
      </div>
      <Field label="Code" hint="On the sticker, as a barcode. Letters, digits and dashes">
        {(control) => <input {...control} type="text" autoComplete="off" maxLength={24} value={code} onChange={(e) => setTypedCode(e.target.value.trim())} />}
      </Field>
      <p className="field__hint">To change its shelves, doors or materials, make it in a job and save it from there.</p>
      {problem && <Notice tone="error">{problem}.</Notice>}
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
