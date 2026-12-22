import { applyChange, orderProblems, type Change, type Order } from '@squarefoot/core';
import { useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { pageLink } from '../routes';
import { useJob } from '../state/JobContext';
import { newRecord } from '../state/records';
import { BuildCard } from './BuildCard';
import { describeChange } from './describe';
import { IdeasCards } from './IdeasCards';
import { SiteCard } from './SiteCard';
import { useSite } from './siteStorage';

/** Looks for what can go wrong or be done better, before anything is cut. */
export function SmartCheckPage() {
  const { order, updateOrder } = useJob();
  const [site, setSite] = useSite(order.id);
  const [last, setLast] = useState<{ before: Order; text: string } | null>(null);

  const apply = (change: Change) => {
    setLast({ before: order, text: describeChange(change, order) });
    updateOrder(applyChange(order, change, newRecord));
  };
  const setHeight = (productId: string, height: number) => {
    const { height: from } = order.products.find((p) => p.id === productId)!;
    apply({ kind: 'resize', productId, side: 'height', from, to: height });
  };
  const undo = () => {
    updateOrder(last!.before);
    setLast(null);
  };

  return (
    <>
      <PageHeader
        title="Smart check"
        description={`For you, not the customer, as it shows your cost. It tries small size changes on job ${order.number} and works out the sheets for each one.`}
      />
      {last && (
        <Notice tone="success" action={<Button onClick={undo}>Undo</Button>}>
          Done: {last.text}.
        </Notice>
      )}
      <ProblemsNotice />
      {order.products.length === 0 ? (
        <EmptyState title="Nothing to check yet">
          Add a product on the Job screen first. <LinkButton variant="secondary" href={pageLink('job')}>Go to Job</LinkButton>
        </EmptyState>
      ) : (
        <>
          {orderProblems(order).length === 0 && <IdeasCards site={site} onApply={apply} />}
          <BuildCard />
          {/* The key gives each job fresh fields */}
          <SiteCard key={order.id} site={site} onChange={setSite} onSetHeight={setHeight} />
        </>
      )}
    </>
  );
}
