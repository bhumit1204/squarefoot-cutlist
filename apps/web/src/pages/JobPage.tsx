import {
  availableMaterials, emptyOrder, nextOrderNumber, sampleCustomers, sampleOrder, saveProduct, type Product,
} from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { InlineEdit } from '../components/InlineEdit';
import { LineIcon } from '../components/LineIcon';
import { SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { SelectField } from '../components/SelectField';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { TextField } from '../components/TextField';
import { hasContent, useJob } from '../state/JobContext';
import { newRecord } from '../state/records';
import { useSettings } from '../state/SettingsContext';
import { useJobPrice } from '../state/useJobPrice';
import { CustomerCard } from './job/CustomerCard';
import { ExtraHardwareCard } from './job/ExtraHardwareCard';
import { MaterialsCard } from './job/MaterialsCard';
import { ProductCard } from './job/ProductCard';
import { ProductGallery } from './job/ProductGallery';
import './JobPage.css';

export function JobPage() {
  const { settings } = useSettings();
  const { customers, order, recent, saved, update, updateOrder, openOrder } = useJob();
  const { amounts, unplaced, old } = useJobPrice();
  const [startedId, setStartedId] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const isEmpty = order.products.length === 0;

  const startNew = () => {
    // An empty job isn't kept, so its number is free again.
    const taken = new Set([...(hasContent(order) ? [order] : []), ...recent].map((o) => o.number));
    let number = order.number;
    while (taken.has(number)) number = nextOrderNumber(number);
    const next = emptyOrder(number, settings, newRecord, availableMaterials(order.materials, settings));
    setStartedId(next.id);
    setAdding(false);
    openOrder(next);
  };
  const loadSample = () => {
    const mine = [order, ...recent].find((o) => o.id === sampleOrder.id);
    const changed = mine && mine.updatedAt !== sampleOrder.updatedAt;
    if (changed && !window.confirm('Undo all your changes to the sample job?')) return;
    // Bring back the job's customer too, if it was deleted.
    const missing = sampleCustomers.filter(
      (c) => c.id === sampleOrder.customerId && !customers.some((k) => k.id === c.id),
    );
    update({ customers: [...customers, ...missing] });
    openOrder(sampleOrder);
  };
  const add = (product: Product) => {
    setAddedId(product.id);
    setAdding(false);
    updateOrder(saveProduct(order, product, newRecord));
  };

  return (
    <>
      <PageHeader
        title={`Job ${order.number}`}
        titleAction={
          <InlineEdit key={order.id} label="Change job number" shown={<LineIcon name="edit" />}>
            <TextField label="Job number" hideLabel required selectOnMount value={order.number} onChange={(number) => updateOrder({ number })} />
          </InlineEdit>
        }
        actions={
          <>
            {recent.length > 0 && (
              <SelectField
                label="Open an earlier job" hideLabel value=""
                options={[
                  { value: '', label: 'Earlier jobs…' },
                  ...recent.map((o) => ({
                    value: o.id,
                    label: [o.number, customers.find((c) => c.id === o.customerId)?.name].filter(Boolean).join(', '),
                  })),
                ]}
                onChange={(id) => openOrder(recent.find((o) => o.id === id)!)}
              />
            )}
            <Button onClick={loadSample}>Load sample job</Button>
            <Button onClick={startNew}>New job</Button>
          </>
        }
      />
      <SaveWarning saved={saved} />
      <SettingsChangedNotice />
      {/* The keys give each job fresh cards */}
      <div className="job__top">
        <CustomerCard key={`customer ${order.id}`} startTyping={order.id === startedId} />
        <MaterialsCard key={`materials ${order.id}`} />
      </div>
      {order.products.map((product) => (
        <ProductCard
          key={product.id} product={product} isNew={product.id === addedId}
          price={amounts?.lines.find((line) => line.productId === product.id)?.amount} priceIsOld={old}
          unplaced={unplaced.filter((u) => order.panels.find((p) => p.id === u.panelId)?.productId === product.id)}
        />
      ))}
      {isEmpty || adding ? (
        <Card
          title="Add a product" description="Tap a picture, or tap a width in mm to start with that size."
          aside={!isEmpty && <Button onClick={() => setAdding(false)}>Cancel</Button>}
        >
          <ProductGallery onAdd={add} />
        </Card>
      ) : (
        <div><Button variant="primary" onClick={() => setAdding(true)}>Add product</Button></div>
      )}
      {(!isEmpty || order.extraHardware.length > 0) && <ExtraHardwareCard />}
    </>
  );
}
