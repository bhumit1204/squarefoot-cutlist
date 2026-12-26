import { goneOffcuts, purchaseList, type JobCut, type OptimizeResult, type Order, type PurchaseList, type Stock } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Badge } from '../components/Badge';
import { Button, LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { MessageDialog } from '../components/MessageDialog';
import { Notice } from '../components/Notice';
import { OpenJobHere } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { UnplacedNotice } from '../components/UnplacedNotice';
import { pageLink } from '../routes';
import { api, messageOf } from '../state/api';
import { useJob } from '../state/JobContext';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { useUnits, type Units } from '../state/useUnits';

const SHEETS: Column[] = [{ label: 'Board or sunmica', size: 'wide' }, { label: 'To buy', numeric: true }, { label: 'Needed', numeric: true }, { label: 'In stock', numeric: true }, { label: 'Sheet size', numeric: true }];
const BANDS: Column[] = [{ label: 'Edge band', size: 'wide' }, { label: 'Metres', numeric: true }];
const HARDWARE: Column[] = [{ label: 'Hardware', size: 'wide' }, { label: 'Cut to' }, { label: 'Pieces', numeric: true }];

type Loaded = { of: string } & ({ stock: Stock; cut: JobCut | null } | { failed: string });

/** What to buy for the job on screen: its sheets less those in stock, and its edge band and hardware. */
export function PurchasePage() {
  const { order } = useJob();
  const layout = useSheetLayout();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const show = (next: Loaded) => isCurrent && setLoaded(next);
    Promise.all([api<Stock>('GET', '/stock'), api<{ cut: JobCut | null }>('GET', `/jobs/${order.id}/cut`)])
      .then(([stock, { cut }]) => show({ of: order.id, stock, cut }), (e) => show({ of: order.id, failed: messageOf(e) }));
    return () => {
      isCurrent = false;
    };
  }, [order.id]);
  const stock = loaded?.of === order.id ? loaded : null;

  return (
    <>
      {/* The customer isn't named, as the list can go to a shop. */}
      <PageHeader
        title="Purchase list" description={`What to buy for job ${order.number}.`}
        actions={<><OpenJobHere /><LinkButton variant="secondary" href={pageLink('sheets')}>Back</LinkButton></>}
      />
      <SettingsChangedNotice />
      <ProblemsNotice />
      {layout.status === 'empty' && <EmptyState title="Nothing to buy yet">This job has no panels.</EmptyState>}
      {layout.status === 'blocked' && <EmptyState title="No list yet">It will appear when the job is ready.</EmptyState>}
      {layout.status === 'failed' && <Notice tone="error">The layout could not be worked out: {layout.error}</Notice>}
      {stock && 'failed' in stock && <Notice tone="error">The stock could not be loaded: {stock.failed}.</Notice>}
      {(layout.status === 'working' || (layout.status === 'ready' && !stock)) && <p role="status">Working out the list…</p>}
      {layout.status === 'ready' && stock && 'stock' in stock && (
        layout.result.unplaced.length > 0 ? <UnplacedNotice unplaced={layout.result.unplaced} order={layout.order} />
          : <List order={layout.order} plain={layout.result} cutting={layout.cutting} stock={stock.stock} cut={stock.cut} />
      )}
    </>
  );
}

/** @param plain without the offcuts from stock */
function List({ order, plain, cutting, stock, cut }: { order: Order; plain: OptimizeResult; cutting: OptimizeResult; stock: Stock; cut: JobCut | null }) {
  const units = useUnits();
  const [sending, setSending] = useState(false);
  const gone = !cut && goneOffcuts(order.stockOffcuts ?? [], stock.offcuts).length > 0;
  const list = purchaseList(order, gone ? plain : cutting, stock.sheets);
  // The sheets of a job that is cut have left the stock already.
  const sheets = cut ? [] : list.sheets;
  const offcuts = gone ? 0 : cutting.sheets.filter((s) => s.stockOffcut).length;
  const isNothing = sheets.every((s) => s.buy === 0) && list.edgeBands.length === 0 && list.hardware.length === 0;

  return (
    <>
      {cut && <p>This job is marked as cut, so its sheets are left out.</p>}
      {gone && <Notice tone="warning">An offcut chosen for this job isn’t in stock any more, so the list counts whole sheets only. Take it off on the Sheet layout screen.</Notice>}
      <div className="row no-print">
        <Button variant="primary" disabled={isNothing} onClick={() => setSending(true)}>Send on WhatsApp</Button>
        <PrintButton />
      </div>
      {sheets.length > 0 && (
        <Card
          title="Sheets"
          description={`${offcuts > 0 ? `${offcuts} ${offcuts === 1 ? 'offcut' : 'offcuts'} from stock ${offcuts === 1 ? 'is' : 'are'} used first. ` : ''}Stock isn’t kept aside for a job, so think of other jobs that need the same sheets.`}
        >
          <DataTable caption="Sheets to buy" columns={SHEETS} lined>
            {sheets.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td className="data-table__cell--numeric">{s.buy > 0 ? <strong>{s.buy}</strong> : <Badge tone="success">Enough</Badge>}</td>
                <td className="data-table__cell--numeric">{s.needed}</td>
                <td className="data-table__cell--numeric">{s.inStock}</td>
                <td className="data-table__cell--numeric">{units.sizesWithUnit(s.sheetLength, s.sheetWidth)}</td>
              </tr>
            ))}
          </DataTable>
        </Card>
      )}
      {list.edgeBands.length > 0 && (
        <Card title="Edge band" description="As measured on the panels. Add some for trimming. It isn’t counted in stock.">
          <DataTable caption="Edge band to buy" columns={BANDS} lined>
            {list.edgeBands.map((b) => (
              <tr key={b.id}><td>{b.name}</td><td className="data-table__cell--numeric"><strong>{b.metres}</strong></td></tr>
            ))}
          </DataTable>
        </Card>
      )}
      {list.hardware.length > 0 && (
        <Card title="Hardware" description="Everything the job needs. It isn’t counted in stock, so leave out what you have.">
          <DataTable caption="Hardware to buy" columns={HARDWARE} lined>
            {list.hardware.map((h) => (
              <tr key={h.id}>
                <td>{h.name}</td>
                <td>{lengthsText(h, units) || '–'}</td>
                <td className="data-table__cell--numeric"><strong>{h.pieces}</strong></td>
              </tr>
            ))}
          </DataTable>
        </Card>
      )}
      {sending && (
        <MessageDialog
          title="Send the purchase list" phone="" to="WhatsApp asks whom to send it to. Take out what you have already."
          text={messageFor(order, sheets, list, units)} onClose={() => setSending(false)}
        />
      )}
    </>
  );
}

/** '2 of 864 mm, 1 of 500 mm' */
const lengthsText = ({ lengths }: PurchaseList['hardware'][number], { withUnit }: Units) =>
  lengths.map(({ length, pieces }) => `${pieces} of ${withUnit(length)}`).join(', ');

/** For a shop: only what to buy, without the customer or the stock. */
function messageFor({ number, settingsSnapshot }: Order, sheets: PurchaseList['sheets'], { edgeBands, hardware }: PurchaseList, units: Units): string {
  const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  return [
    'Hello,', `We need this (${number}):`, '',
    ...sheets.filter((s) => s.buy > 0).map((s) => `- ${s.name}, ${units.sizesWithUnit(s.sheetLength, s.sheetWidth)}: ${count(s.buy, 'sheet')}`),
    ...edgeBands.map((b) => `- ${b.name}: ${b.metres} m`),
    ...hardware.map((h) => `- ${h.name}: ${h.lengths.length > 0 ? lengthsText(h, units) : count(h.pieces, 'piece')}`),
    '', 'Please tell us the price and when we can have it.', '', settingsSnapshot.company.name,
  ].join('\n').trim();
}
