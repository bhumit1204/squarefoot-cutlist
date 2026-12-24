import { paymentStatus, type Paise, type SavedDocument } from '@squarefoot/core';
import { Badge } from '../../components/Badge';
import { longDate, rupees, wholeRupees } from '../../format';
import { pageLink } from '../../routes';
import { useSession } from '../../state/SessionContext';
import { useMoney } from '../../state/usePayments';
import { METHOD_NAMES } from './PaymentDialog';
import './PaymentsOfJob.css';

/** Whether a bill is paid, and how much is left. */
export function PaidBadge({ total, paid }: { total: Paise; paid: Paise }) {
  if (paid > total) return <Badge tone="warning">Return {wholeRupees(paid - total)}</Badge>;
  const status = paymentStatus(total, paid);
  if (status === 'paid') return <Badge tone="success">Paid</Badge>;
  return <Badge tone="warning">{status === 'part' ? 'Part paid' : 'Due'}</Badge>;
}

/** Above a bill, and never on paper: what was paid for it so far. */
export function PaymentsOfJob({ bill, paid }: { bill: SavedDocument; paid: Paise }) {
  const canSeeAll = useSession().can('payments');
  return (
    <div className="job-payments no-print">
      <p className="job-payments__state">
        <PaidBadge total={bill.total} paid={paid} />{' '}
        {wholeRupees(paid)} received{paid < bill.total && `, ${wholeRupees(bill.total - paid)} still to be paid`}
      </p>
      {canSeeAll && paid !== 0 && <List jobId={bill.jobId} />}
    </div>
  );
}

function List({ jobId }: { jobId: string }) {
  const { money } = useMoney(true);
  const payments = (money?.payments ?? []).filter((p) => p.jobId === jobId && !p.cancelled);
  return (
    <ul className="job-payments__list">
      {payments.map((p) => (
        <li key={p.id}>
          <a href={pageLink('billing', `receipt-${p.id}`)}>{p.number}</a>: {rupees(p.amount)} {p.kind === 'returned' ? 'given back' : 'received'} on{' '}
          {longDate(p.date, 'short')}, {METHOD_NAMES[p.method]}
        </li>
      ))}
    </ul>
  );
}
