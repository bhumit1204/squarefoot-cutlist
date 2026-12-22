import { useMemo, useState } from 'react';
import { rupees } from '../format';
import type { PageId } from '../routes';
import { useJob } from '../state/JobContext';
import { priceJob } from '../state/priceJob';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { NextLink } from './StepBar';
import './SummaryBar.css';

interface Totals {
  sheets: string;
  total: string;
  /** Why there is no total. */
  reason?: string;
}

const count = (items: { quantity: number }[]) => String(items.reduce((sum, item) => sum + item.quantity, 0));

/** The job in four figures, always in view at the bottom of the screen. */
export function SummaryBar({ current }: { current: PageId }) {
  const { order } = useJob();
  const totals = useTotals();
  // While a new layout is worked out, the old figures stay, but faded.
  const [shown, setShown] = useState<Totals>({ sheets: '…', total: '…' });
  if (totals && totals !== shown) setShown(totals);

  return (
    <aside className="summary-bar no-print" aria-label="Job summary">
      <div className="summary-bar__inner">
        <dl className="summary-bar__figures">
          <Figure label="Products" value={count(order.products)} />
          <Figure label="Panels" value={count(order.panels)} />
          <Figure label="Sheets" value={shown.sheets} old={!totals} />
          <Figure label="Total with GST" value={shown.total} note={shown.reason} old={!totals} main />
        </dl>
        <NextLink current={current} variant="secondary" />
      </div>
    </aside>
  );
}

function Figure({ label, value, note, old, main }: {
  label: string;
  value: string;
  note?: string | undefined;
  old?: boolean;
  main?: boolean;
}) {
  return (
    <div className={`summary-bar__figure${old ? ' summary-bar__figure--old' : ''}${main ? ' summary-bar__figure--main' : ''}`}>
      <dt>{label}</dt>
      <dd>{note ? <span className="summary-bar__note">{note}</span> : value}</dd>
    </div>
  );
}

/** null while the layout is being worked out. */
function useTotals(): Totals | null {
  const { customers, order, pricing } = useJob();
  const layout = useSheetLayout();
  const customer = customers.find((c) => c.id === order.customerId);

  return useMemo(() => {
    const without = (sheets: string, reason: string): Totals => ({ sheets, total: '–', reason });
    switch (layout.status) {
      case 'working': return null;
      case 'empty': return { sheets: '0', total: '–' };
      case 'blocked': return without('–', 'Job isn’t ready yet');
      case 'failed': return without('–', 'Layout failed');
      case 'ready': {
        const sheets = String(layout.result.sheets.length);
        if (layout.result.unplaced.length > 0) return without(sheets, 'Some panels don’t fit');
        if (!customer) return without(sheets, 'Choose a customer');
        const { amounts } = priceJob(layout.order, layout.result, customer, pricing);
        if (!amounts) return without(sheets, 'Sq.ft. rate missing');
        // The total is always whole rupees.
        return { sheets, total: rupees(amounts.total).replace(/\.00$/, '') };
      }
    }
  }, [layout, customer, pricing]);
}
