import type { OptimizeResult, Order } from '@squarefoot/core';
import { LinkButton } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Notice, SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { StatCard } from '../components/StatCard';
import { Toggle } from '../components/Toggle';
import { UnplacedNotice } from '../components/UnplacedNotice';
import { rupees } from '../format';
import { pageLink } from '../routes';
import { useJob } from '../state/JobContext';
import { priceJob } from '../state/priceJob';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { BillDetails } from './quotation/BillDetails';
import { BillDocument } from './quotation/BillDocument';
import { CostCard } from './quotation/CostCard';
import './QuotationPage.css';

export function QuotationPage() {
  const { saved } = useJob();
  const layout = useSheetLayout();

  return (
    <>
      {/* Only the quotation or bill itself goes on paper */}
      <div className="no-print">
        <PageHeader
          title="Quotation" description="The cost breakdown is for you. Only the document below it is printed."
          actions={layout.status === 'ready' && layout.result.unplaced.length === 0 && <PrintButton />}
        />
      </div>
      <SaveWarning saved={saved} />
      <SettingsChangedNotice />
      <ProblemsNotice />
      {layout.status === 'empty' && <EmptyState title="Nothing to price yet">Add a product on the Job screen first.</EmptyState>}
      {layout.status === 'blocked' && <EmptyState title="No price yet">It will appear when the job is ready.</EmptyState>}
      {layout.status === 'working' && (
        <div role="status">
          <EmptyState title="Working out the price…">The sheets are laid out first, to know how many to charge.</EmptyState>
        </div>
      )}
      {layout.status === 'failed' && <Notice tone="error">The sheets could not be laid out: {layout.error}</Notice>}
      {layout.status === 'ready' && (
        layout.result.unplaced.length > 0 ? (
          <>
            <UnplacedNotice unplaced={layout.result.unplaced} order={layout.order} />
            <EmptyState title="No price yet">Every panel must fit on a sheet first, or the price would be too low.</EmptyState>
          </>
        ) : <Priced order={layout.order} result={layout.result} />
      )}
    </>
  );
}

function Priced({ order, result }: { order: Order; result: OptimizeResult }) {
  const { customers, pricing, documentKind, update } = useJob();
  const customer = customers.find((c) => c.id === order.customerId);
  const { cost, amounts, noRate } = priceJob(order, result, customer, pricing);
  const above = amounts && amounts.taxable - cost.cost;

  return (
    <>
      <div className="quotation__options no-print">
        <Toggle
          label="Document" value={documentKind} onChange={(kind) => update({ documentKind: kind })}
          options={[{ value: 'quotation', label: 'Quotation' }, { value: 'bill', label: 'Bill' }]}
        />
        <Toggle
          label="Pricing" value={pricing} onChange={(mode) => update({ pricing: mode })}
          options={[{ value: 'cost', label: 'Cost + margin' }, { value: 'sqft', label: 'Per sq.ft.' }]}
        />
      </div>
      {!customer && <Notice tone="warning" action={<LinkButton href={pageLink('job')}>Go to Job</LinkButton>}>Choose a customer on the Job screen first.</Notice>}
      {customer && documentKind === 'bill' && <BillDetails key={customer.id} customer={customer} />}
      {noRate.length > 0 && (
        <Notice tone="warning">
          Per sq.ft. pricing needs a rate for {noRate.map((p) => p.name).join(', ')}. Enter it on the Job screen, under More options.
        </Notice>
      )}
      {amounts && above !== null && (
        <div className="card-grid no-print">
          <StatCard label="Your cost" icon="cost" tone="amber" value={rupees(cost.cost)} />
          <StatCard
            label="Price before GST" icon="price" tone="blue" value={rupees(amounts.taxable)}
            note={`${rupees(Math.abs(above))} ${above < 0 ? 'below' : 'above'} cost`}
          />
          <StatCard label="Total with GST" icon="total" tone="green" value={rupees(amounts.total)} />
        </div>
      )}
      <CostCard cost={cost} order={order} pricing={pricing} />
      {amounts && customer && (documentKind === 'quotation' || customer.stateCode) && <BillDocument kind={documentKind} amounts={amounts} order={order} customer={customer} />}
    </>
  );
}
