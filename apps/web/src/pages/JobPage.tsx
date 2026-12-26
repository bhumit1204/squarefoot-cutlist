import { saveProduct, type Product } from '@squarefoot/core';
import { useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { InlineEdit } from '../components/InlineEdit';
import { LineIcon } from '../components/LineIcon';
import { OpenJobButton } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { SetupNotice } from '../components/SetupNotice';
import { TextField } from '../components/TextField';
import { pageLink } from '../routes';
import { useJob } from '../state/JobContext';
import { newRecord } from '../state/records';
import { useSession } from '../state/SessionContext';
import { useJobPrice } from '../state/useJobPrice';
import { useNewJob } from '../state/useNewJob';
import { CustomerCard } from './job/CustomerCard';
import { ExtraHardwareCard } from './job/ExtraHardwareCard';
import { MaterialsCard } from './job/MaterialsCard';
import { ProductCard } from './job/ProductCard';
import { ProductGallery } from './job/ProductGallery';
import './JobPage.css';

export function JobPage() {
  const { order, updateOrder } = useJob();
  const newJob = useNewJob();
  const { can } = useSession();
  const { amounts, unplaced, old } = useJobPrice();
  const [startedId, setStartedId] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const isEmpty = order.products.length === 0;

  const startNew = () => {
    setAdding(false);
    setStartedId(newJob());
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
            <OpenJobButton />
            {!isEmpty && can('products') && <LinkButton variant="secondary" href={pageLink('stickers', 'job')}>Stickers</LinkButton>}
            <Button onClick={startNew}>New job</Button>
          </>
        }
      />
      <SetupNotice />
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
          title="Add a product" description="Tap a picture, or tap a width to start with that size."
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
