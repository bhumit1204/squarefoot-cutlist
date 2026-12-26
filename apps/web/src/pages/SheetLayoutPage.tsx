import { useCallback, useState } from 'react';
import { sheetType, sheetUsage, type OptimizeResult, type Order } from '@squarefoot/core';
import { LinkButton } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { OpenJobHere } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { Tabs } from '../components/Tabs';
import { UnplacedNotice } from '../components/UnplacedNotice';
import { percent } from '../format';
import { pageLink } from '../routes';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { MaterialSheets } from './sheets/MaterialSheets';
import { ProductLegend } from './sheets/ProductLegend';
import { StockCard } from './sheets/StockCard';
import { UsedInPanel } from './sheets/UsedInPanel';
import type { SheetFocus } from './sheets/usedIn';
import './SheetLayoutPage.css';

const ALL = 'all';
const sheetCount = (n: number) => `${n} ${n === 1 ? 'sheet' : 'sheets'}`;

export function SheetLayoutPage() {
  const { customers, order } = useJob();
  const { can } = useSession();
  const latest = useSheetLayout();
  // While a change is worked out, the layout from before stays, so that the screen doesn't jump.
  const [ready, setReady] = useState(latest);
  if (latest.status === 'ready' && latest !== ready) setReady(latest);
  const layout = latest.status === 'working' && ready.status === 'ready' && ready.order.id === order.id ? ready : latest;
  const customer = customers.find((c) => c.id === order.customerId);

  return (
    <>
      <PageHeader
        title="Sheet layout"
        description={<>
          Job {order.number}{customer && `, ${customer.name}`}. Drawn with cut sizes.
          <span className="no-print"> Point at a piece, or tap it, to see where it is used.</span>
        </>}
        actions={<><OpenJobHere />{latest.status === 'ready' && <><LinkButton variant="secondary" href={pageLink('purchase')}>Purchase list</LinkButton><PrintButton /></>}</>}
      />
      <SettingsChangedNotice />
      <ProblemsNotice />
      {layout.status === 'empty' && (
        <EmptyState title="No panels yet">{can('jobs') ? 'Add a product on the Job screen first.' : 'This job has no products. Open another job.'}</EmptyState>
      )}
      {layout.status === 'blocked' && (
        <EmptyState title="No layout yet">It will appear when the job is ready.</EmptyState>
      )}
      {layout.status === 'working' && (
        <div role="status">
          <EmptyState title="Working out the layout…">This can take a few seconds on a large job.</EmptyState>
        </div>
      )}
      {layout.status === 'failed' && <Notice tone="error">The layout could not be worked out: {layout.error}</Notice>}
      {layout.status === 'ready' && <Layout result={layout.cutting} plain={layout.result} order={layout.order} />}
    </>
  );
}

/** @param plain without the offcuts from stock */
function Layout({ result, plain, order }: { result: OptimizeResult; plain: OptimizeResult; order: Order }) {
  const { can } = useSession();
  const { materials, laminates } = order.settingsSnapshot;
  const find = (id: string) => sheetType(id, order.settingsSnapshot)!;
  const boards = sheetUsage(result.sheets.filter((s) => materials.some((m) => m.id === s.materialId)), materials);
  const sunmica = sheetUsage(result.sheets.filter((s) => laminates.some((l) => l.id === s.materialId)), laminates);
  // Some may be cut from offcuts alone.
  const used = result.perMaterial.filter((usage) => result.sheets.some((s) => s.materialId === usage.materialId));
  const offcuts = result.sheets.filter((s) => s.stockOffcut).length;
  const tabs = used.map((usage) => {
    const { name, colour } = find(usage.materialId);
    // The colour is only needed to tell apart two materials with the same name.
    const sameName = used.filter((u) => find(u.materialId).name === name);
    return {
      id: usage.materialId,
      label: sameName.length > 1 && colour ? `${name}, ${colour}` : name,
      note: usage.sheets > 0 ? sheetCount(usage.sheets) : 'offcuts',
    };
  });
  const [chosen, setChosen] = useState<string | null>(null);
  // The chosen material may no longer be part of the job.
  const selected = chosen === ALL || tabs.some((t) => t.id === chosen) ? chosen! : (tabs[0]?.id ?? ALL);
  const shown = selected === ALL ? used : used.filter((usage) => usage.materialId === selected);

  const [focus, setFocus] = useState<SheetFocus | null>(null);
  const changeFocus = useCallback((next: SheetFocus) =>
    setFocus((now) => (now && JSON.stringify(now) === JSON.stringify(next) ? now : next)), []);
  // Until something is pointed at, and after changing to another material: its first sheet.
  const first = shown[0] && { materialId: shown[0].materialId, sheetNumber: 1, placement: null };
  const shownFocus = shown.some((usage) => usage.materialId === focus?.materialId) ? focus : (first ?? null);

  return (
    <>
      <UnplacedNotice unplaced={result.unplaced} order={order} />
      <div className="sheet-layout__summary">
        <p>
          <strong>{sheetCount(boards.sheets)} in total</strong>, {percent(boards.wastage)} wastage.
          {offcuts > 0 && <> {offcuts} {offcuts === 1 ? 'offcut' : 'offcuts'} from stock {offcuts === 1 ? 'is' : 'are'} used first.</>}
          {sunmica.sheets > 0 && <> And <strong>{sheetCount(sunmica.sheets)} of sunmica</strong>, {percent(sunmica.wastage)} wastage.</>}
          {shown.length < used.length && (
            <span className="print-only"> This printout shows only {tabs.find((t) => t.id === selected)!.label}.</span>
          )}
        </p>
        <ProductLegend order={order} />
      </div>
      {result.unplaced.length === 0 && can('cutting') && <StockCard key={order.id} result={result} plain={plain} order={order} />}
      {used.length > 0 && (
        <Tabs
          label="Material" selected={selected} onSelect={setChosen}
          tabs={used.length > 1 ? [...tabs, { id: ALL, label: 'Show all', note: 'to print everything' }] : tabs}
        >
          <div className="sheet-layout__columns">
            <UsedInPanel result={result} order={order} focus={shownFocus} />
            <div className="stack">
              {shown.map((usage) => (
                <MaterialSheets
                  key={usage.materialId} usage={usage} order={order} focus={shownFocus} onFocus={changeFocus}
                  sheets={result.sheets.filter((s) => s.materialId === usage.materialId)}
                />
              ))}
            </div>
          </div>
        </Tabs>
      )}
    </>
  );
}
