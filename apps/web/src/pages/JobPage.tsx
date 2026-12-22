import {
  createProduct, emptyOrder, formatDecimal, nextOrderNumber, putProduct, sampleCustomers, sampleOrder,
  sqftHundredths, type Product,
} from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { StatCard } from '../components/StatCard';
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

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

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

  const area = sum(order.products.map((p) => p.quantity * sqftHundredths(p.width, p.height)));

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
      <div className="card-grid">
        <StatCard label="Products" value={String(sum(order.products.map((p) => p.quantity)))} />
        <StatCard label="Panels to cut" value={String(sum(order.panels.map((p) => p.quantity)))} />
        <StatCard label="Front area" value={`${formatDecimal(area, 2)} sq.ft.`} />
      </div>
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
