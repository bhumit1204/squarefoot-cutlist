import { wholeRupees } from '../../format';
import { pageLink } from '../../routes';
import type { MonthOfSales } from './salesByMonth';
import './SalesPanel.css';

const monthName = (month: string, length: 'short' | 'long') =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: length, timeZone: 'UTC' });

/** What was billed this month, next to the months before it. */
export function SalesPanel({ months }: { months: MonthOfSales[] }) {
  const current = months.at(-1)!;
  const before = months.at(-2)!;
  const most = Math.max(...months.map((m) => m.total), 1);
  const billsOf = ({ bills }: MonthOfSales) => `${bills} ${bills === 1 ? 'bill' : 'bills'}`;
  return (
    <section className="sales" aria-labelledby="sales-title">
      <div className="sales__figures">
        <h2 id="sales-title" className="sales__title">Billed in {monthName(current.month, 'long')}</h2>
        <p className="sales__total">{wholeRupees(current.total)}</p>
        <p className="sales__note">{billsOf(current)}, with GST. {monthName(before.month, 'long')}: {wholeRupees(before.total)}</p>
        <a className="sales__link" href={pageLink('reports')}>Open reports</a>
      </div>
      <ul className="sales__chart" aria-label="Billed in each month">
        {months.map((m) => (
          <li key={m.month} className={`sales__month${m === current ? ' sales__month--current' : ''}`} tabIndex={0}>
            <span className="sales__tip">{wholeRupees(m.total)}<br />{billsOf(m)}</span>
            <span className="sales__track"><span className="sales__bar" style={{ height: `${(m.total / most) * 100}%` }} /></span>
            <span className="sales__name">{monthName(m.month, 'short')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
