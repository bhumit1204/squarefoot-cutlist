import {
  createProduct, emptyOrder, nextOrderNumber, putProduct, sampleCustomers, sampleOrder, type Product,
} from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { TextField } from '../components/TextField';
import { useJob } from '../state/JobContext';
import { newRecord } from '../state/records';
import { useSettings } from '../state/SettingsContext';
import { CustomerCard } from './job/CustomerCard';
import { ExtraHardwareCard } from './job/ExtraHardwareCard';
import { ProductCard } from './job/ProductCard';

const PRODUCT_TYPES: { type: Product['type']; label: string }[] = [
  { type: 'wardrobe', label: 'Add wardrobe' },
  { type: 'kitchenBase', label: 'Add kitchen base' },
  { type: 'tvUnit', label: 'Add TV unit' },
];

export function JobPage() {
  const { settings } = useSettings();
  const { customers, order, saved, update, updateOrder } = useJob();
  const [addedId, setAddedId] = useState<string | null>(null);

  const confirmReplace = () =>
    order.products.length === 0 ||
    window.confirm(`Replace ${order.number}? Only one job is kept, so this one will be lost.`);

  const startNew = () => {
    if (confirmReplace()) update({ order: emptyOrder(nextOrderNumber(order.number), settings, newRecord) });
  };
  const loadSample = () => {
    if (!confirmReplace()) return;
    // Bring back the job's customer too, if it was deleted.
    const missing = sampleCustomers.filter(
      (c) => c.id === sampleOrder.customerId && !customers.some((k) => k.id === c.id),
    );
    update({ order: sampleOrder, customers: [...customers, ...missing] });
  };
  const add = (type: Product['type']) => {
    const product = createProduct(type, order.products, order.settingsSnapshot, newRecord);
    setAddedId(product.id);
    updateOrder(putProduct(order, product, newRecord));
  };

  return (
    <>
      <PageHeader
        title={`Job ${order.number}`}
        description="Choose a customer and add the products to make. Saved in this browser only."
        actions={
          <>
            <Button onClick={loadSample}>Load sample job</Button>
            <Button onClick={startNew}>New job</Button>
          </>
        }
      />
      <SaveWarning saved={saved} />
      <SettingsChangedNotice />
      <Card title="Job details">
        <div className="form-grid">
          <TextField key={order.id} label="Job number" required value={order.number} onChange={(number) => updateOrder({ number })} />
        </div>
      </Card>
      <CustomerCard />
      {order.products.map((product) => (
        <ProductCard key={product.id} product={product} isNew={product.id === addedId} />
      ))}
      <Card
        title="Add a product"
        description={order.products.length === 0 ? 'This job has no products yet.' : 'It starts with the same materials as the last one.'}
      >
        <div className="row">
          {PRODUCT_TYPES.map(({ type, label }) => (
            <Button key={type} variant="primary" onClick={() => add(type)}>{label}</Button>
          ))}
        </div>
      </Card>
      <ExtraHardwareCard />
    </>
  );
}
