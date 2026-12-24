import { financialYear, gstCsv, indianDate, type Report } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { SelectField } from '../components/SelectField';
import { StatCard } from '../components/StatCard';
import { longDate, percent, rupees, wholeRupees } from '../format';
import { pageLink } from '../routes';
import { api, messageOf } from '../state/api';
import { stateName } from '../states';
import { METHOD_NAMES } from './billing/PaymentDialog';
import './ReportsPage.css';

type Choice = 'month' | 'lastMonth' | 'year' | 'lastYear' | 'own';
const CHOICES: { value: Choice; label: string }[] = [
  { value: 'month', label: 'This month' }, { value: 'lastMonth', label: 'Last month' },
  { value: 'year', label: 'This financial year' }, { value: 'lastYear', label: 'Last financial year' }, { value: 'own', label: 'Other dates' },
];

/** The first and last day of a period, by the date in India. */
function periodOf(choice: Exclude<Choice, 'own'>, today: string): [string, string] {
  const [year, month] = today.split('-').map(Number) as [number, number];
  const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const april = month >= 4 ? year : year - 1;
  switch (choice) {
    case 'month': return [day(year, month - 1, 1), day(year, month, 0)];
    case 'lastMonth': return [day(year, month - 2, 1), day(year, month - 1, 0)];
    case 'year': return [day(april, 3, 1), day(april + 1, 2, 31)];
    case 'lastYear': return [day(april - 1, 3, 1), day(april, 2, 31)];
  }
}

const COLUMNS: Column[] = [
  { label: 'Bill' }, { label: 'Date' }, { label: 'Customer', size: 'wide' }, { label: 'GSTIN' }, { label: 'Before GST (₹)', numeric: true },
  { label: 'CGST (₹)', numeric: true }, { label: 'SGST (₹)', numeric: true }, { label: 'IGST (₹)', numeric: true }, { label: 'Total (₹)', numeric: true },
  { label: 'Profit (₹)', numeric: true },
];
const plain = (paise: number) => rupees(paise).replace('₹', '');

/** Sales, GST, money received, profit and material used. Only for the owner. */
export function ReportsPage() {
  const today = indianDate(new Date());
  const [choice, setChoice] = useState<Choice>('month');
  const [[from, to], setPeriod] = useState(() => periodOf('month', today));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isValid = from !== '' && to !== '' && from <= to;
  useEffect(() => {
    if (!isValid) return;
    let isCurrent = true;
    api<Report>('GET', `/reports?from=${from}&to=${to}`).then(
      (r) => { if (isCurrent) { setReport(r); setError(null); } }, (e) => isCurrent && setError(messageOf(e)),
    );
    return () => {
      isCurrent = false;
    };
  }, [from, to, isValid]);

  const choose = (next: Choice) => {
    setChoice(next);
    if (next !== 'own') setPeriod(periodOf(next, today));
  };
  const date = (label: string, value: string, onChange: (value: string) => void) => (
    <Field label={label}>{(control) => <input {...control} type="date" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
  );
  const isShown = report?.from === from && report.to === to;

  return (
    <>
      <PageHeader
        title="Reports" description={isValid ? `${longDate(from)} to ${longDate(to)}. Only you can see this.` : 'Only you can see this.'}
        actions={isShown && <><Button disabled={report.bills.length === 0} onClick={() => download(report)}>Download GST list</Button><PrintButton /></>}
      />
      <div className="reports__period no-print">
        <SelectField label="Period" value={choice} options={CHOICES} onChange={choose} />
        {choice === 'own' && <>{date('From', from, (v) => setPeriod([v, to]))}{date('To', to, (v) => setPeriod([from, v]))}</>}
      </div>
      {!isValid && <Notice tone="warning">The first day must be before the last.</Notice>}
      {error && <Notice tone="error">{error}.</Notice>}
      {isValid && !error && !isShown && <p role="status">Loading…</p>}
      {isValid && isShown && <Shown report={report} />}
    </>
  );
}

function Shown({ report }: { report: Report }) {
  const { sales, received, bills, sheets, due } = report;
  const cancelled = bills.length - sales.count;
  return (
    <>
      <div className="card-grid">
        <StatCard label="Sales with GST" icon="total" tone="green" value={wholeRupees(sales.total)} note={`${sales.count} ${sales.count === 1 ? 'bill' : 'bills'}`} />
        <StatCard
          label="Profit before GST" icon="price" tone="blue" value={wholeRupees(sales.profit)}
          note={sales.taxable > 0 ? `${percent(Math.round((sales.profit * 10_000) / sales.taxable))} of sales` : undefined}
        />
        <StatCard label="Received" icon="cost" tone="green" value={wholeRupees(received.total)} note={received.byMethod.map((m) => `${METHOD_NAMES[m.method]} ${wholeRupees(m.amount)}`).join(', ')} />
        <StatCard label="Still due today" icon="total" tone="amber" value={wholeRupees(due)} note="For all bills" />
      </div>
      <Card title="Bills and GST" description="Profit is the price before GST less what the job cost by the rates in Setup.">
        {bills.length === 0 ? <EmptyState title="No bills in this period">Choose another period.</EmptyState> : (
          <>
            <DataTable caption="Bills and GST" columns={COLUMNS} lined>
              {bills.map((b) => {
                const { taxable, gst, total } = b.amounts;
                return (
                  <tr key={b.id}>
                    <td><a href={pageLink('billing', b.id)}>{b.number}</a></td>
                    <td className="reports__date">{longDate(b.date, 'short')}</td>
                    <td>{b.customer.name}</td>
                    <td>{b.customer.gstin}</td>
                    {b.cancelledOn ? <td colSpan={6} className="data-table__cell--numeric"><Badge tone="error">Cancelled</Badge></td>
                      : [taxable, gst.cgst, gst.sgst, gst.igst, total, taxable - b.cost].map((n, i) => <td key={i} className="data-table__cell--numeric">{plain(n)}</td>)}
                  </tr>
                );
              })}
              <tr className="reports__sum">
                <td colSpan={4}>Total{cancelled > 0 && `, without ${cancelled} cancelled`}</td>
                {[sales.taxable, sales.cgst, sales.sgst, sales.igst, sales.total, sales.profit].map((n, i) => <td key={i} className="data-table__cell--numeric">{plain(n)}</td>)}
              </tr>
            </DataTable>
          </>
        )}
      </Card>
      {sheets.length > 0 && (
        <Card title="Sheets used" description="For jobs that were marked as cut in this period.">
          <DataTable caption="Sheets used" columns={[{ label: 'Board or sunmica', size: 'wide' }, { label: 'Sheets', numeric: true }]} lined>
            {sheets.map((s) => <tr key={s.name}><td>{s.name}</td><td className="data-table__cell--numeric">{s.sheets}</td></tr>)}
          </DataTable>
        </Card>
      )}
    </>
  );
}

/** A CSV file, which Excel opens. */
function download(report: Report) {
  const url = URL.createObjectURL(new Blob([gstCsv(report, stateName)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `gst-${financialYear(report.from)}-${report.from}-to-${report.to}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
