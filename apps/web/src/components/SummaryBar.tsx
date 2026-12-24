import { wholeRupees } from '../format';
import { pageLink, useCanOpen, type PageId } from '../routes';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useJobPrice } from '../state/useJobPrice';
import { LinkButton } from './Button';
import { NextLink } from './StepBar';
import './SummaryBar.css';

const count = (items: { quantity: number }[]) => String(items.reduce((sum, item) => sum + item.quantity, 0));

/** The job in four figures, always in view at the bottom of the screen. */
export function SummaryBar({ current }: { current: PageId }) {
  const seesPrices = useCanOpen()('quotation');
  const { can } = useSession();
  const { order } = useJob();
  const { sheets, laminateSheets, amounts, reason, old } = useJobPrice();
  const blank = order.products.length > 0 && old ? '…' : '–';

  return (
    <aside className="summary-bar no-print" aria-label="Job summary">
      <div className="summary-bar__inner">
        <dl className="summary-bar__figures">
          <Figure label="Products" value={count(order.products)} />
          <Figure label="Panels" value={count(order.panels)} />
          <Figure label="Sheets" value={sheets === null ? blank : `${sheets}${laminateSheets > 0 ? ` + ${laminateSheets} sunmica` : ''}`} old={old} />
          {seesPrices && <Figure label="Total with GST" value={amounts ? wholeRupees(amounts.total) : blank} note={reason} old={old} main />}
        </dl>
        {/* A quote needs nothing from the steps in between */}
        {current === 'job' && seesPrices
          ? <LinkButton href={pageLink('quotation')}>{can('quotations') ? 'Show quotation' : 'Make a bill'}</LinkButton>
          : <NextLink current={current} variant="secondary" />}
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
