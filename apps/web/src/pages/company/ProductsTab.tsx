import { priceWithGst, type CatalogueItem, type Product } from '@squarefoot/core';
import { useState } from 'react';
import { Button, LinkButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { DeleteButton } from '../../components/DeleteButton';
import { EmptyState } from '../../components/EmptyState';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { wholeRupees } from '../../format';
import { pageLink } from '../../routes';
import { api } from '../../state/api';
import { useJob } from '../../state/JobContext';
import { useSession } from '../../state/SessionContext';
import { useSettings } from '../../state/SettingsContext';
import { useAction } from '../../state/useAction';
import { useUnits } from '../../state/useUnits';
import { ProductSketch } from '../job/ProductSketch';
import { newProduct, ProductDialog } from './ProductDialog';

const COLUMNS: Column[] = [
  { label: 'Drawing', size: 'narrow', hideLabel: true },
  { label: 'Product', size: 'wide' },
  { label: 'Code' },
  { label: 'Price with GST (₹)', numeric: true },
  { label: 'Actions', hideLabel: true },
];

/** The standard products, which can be added to any job and have a sticker with a barcode. */
export function ProductsTab() {
  const { catalogue, order, update } = useJob();
  const { isOwner, can } = useSession();
  const { settings } = useSettings();
  const { sizesWithUnit } = useUnits();
  const { run, error } = useAction();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<{ product: Product; item?: CatalogueItem } | null>(null);

  const wanted = search.trim().toLowerCase();
  const matches = catalogue.filter(({ code, product }) => `${code} ${product.name}`.toLowerCase().includes(wanted));
  const add = () => setOpen({ product: newProduct('wardrobe', order.materials, settings) });
  const remove = (item: CatalogueItem) => {
    if (!window.confirm(`Delete ${item.product.name} from the products list? Jobs that use it stay as they are.`)) return;
    void run(async () => {
      await api('DELETE', `/catalogue/${item.id}`);
      update({ catalogue: catalogue.filter((other) => other.id !== item.id) });
    });
  };

  return (
    <>
      <Card
        title="Products" description="What you make often, with a code and a price. Add them to a job with one tap, and print their stickers."
        aside={
          <div className="row">
            {catalogue.length > 0 && <LinkButton variant="secondary" href={pageLink('stickers', 'products')}>Print stickers</LinkButton>}
            {!can('jobs') && <LinkButton variant="secondary" href={pageLink('stickers', 'job')}>Stickers of a job</LinkButton>}
            {isOwner && <LinkButton variant="secondary" href={pageLink('import')}>Import from Excel</LinkButton>}
            {isOwner && <Button variant="primary" onClick={add}>Add product</Button>}
          </div>
        }
      >
        {error && <Notice tone="error">{error}.</Notice>}
        {catalogue.length === 0 ? (
          <EmptyState title="No products yet">
            {isOwner ? 'Add one here, or make it in a job and choose “Save to the products list” under More options.' : 'The owner can add them.'}
          </EmptyState>
        ) : (
          <div className="stack">
            {catalogue.length > 5 && <TextField label="Find" hint="Name or code" value={search} onChange={setSearch} />}
            <DataTable caption="Products" columns={COLUMNS} lined>
              {matches.map((item, i) => (
                <tr key={item.id}>
                  <td><ProductSketch product={item.product} settings={settings} colour={`product-colour--${(i % 8) + 1}`} size="tiny" /></td>
                  <td>
                    {item.product.name}
                    <div className="data-table__sub">{sizesWithUnit(item.product.width, item.product.height, item.product.depth)}</div>
                  </td>
                  <td>{item.code}</td>
                  <td className="data-table__cell--numeric">
                    {item.product.fixedPrice ? wholeRupees(priceWithGst(item.product.fixedPrice, settings.gst)).replace('₹', '') : 'By cost'}
                  </td>
                  <td>
                    {isOwner && (
                      <div className="row">
                        <Button aria-label={`Change ${item.product.name}`} onClick={() => setOpen({ product: item.product, item })}>Change</Button>
                        <DeleteButton name={item.product.name} onClick={() => remove(item)} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
      {open && <ProductDialog {...open} canChangeType={!open.item} onClose={() => setOpen(null)} />}
    </>
  );
}
