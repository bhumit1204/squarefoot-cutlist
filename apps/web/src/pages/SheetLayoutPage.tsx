import { useState } from 'react';
import { sheetUsage, type OptimizeResult, type Order } from '@squarefoot/core';
import { EmptyState } from '../components/EmptyState';
import { Notice, SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { Tabs } from '../components/Tabs';
import { UnplacedNotice } from '../components/UnplacedNotice';
import { percent } from '../format';
import { useJob } from '../state/JobContext';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { MaterialSheets } from './sheets/MaterialSheets';
import { ProductLegend } from './sheets/ProductLegend';
import './SheetLayoutPage.css';

const ALL = 'all';
const sheetCount = (n: number) => `${n} ${n === 1 ? 'sheet' : 'sheets'}`;

export function SheetLayoutPage() {
  const { customers, order, saved } = useJob();
  const layout = useSheetLayout();
  const customer = customers.find((c) => c.id === order.customerId);

  return (
    <>
      <PageHeader
        title="Sheet layout"
        description={`Job ${order.number}${customer ? `, ${customer.name}` : ''}. Drawn with cut sizes in mm.`}
        actions={layout.status === 'ready' && <PrintButton />}
      />
      <SaveWarning saved={saved} />
      <SettingsChangedNotice />
      <ProblemsNotice />
      {layout.status === 'empty' && (
        <EmptyState title="No panels yet">Add a product on the Job screen first.</EmptyState>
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
      {layout.status === 'ready' && <Layout result={layout.result} order={layout.order} />}
    </>
  );
}

function Layout({ result, order }: { result: OptimizeResult; order: Order }) {
  const { materials } = order.settingsSnapshot;
  const all = sheetUsage(result.sheets, materials);
  const used = result.perMaterial.filter((usage) => usage.sheets > 0);
  const tabs = used.map((usage) => {
    const { name, colour } = materials.find((m) => m.id === usage.materialId)!;
    // The colour is only needed to tell apart two materials with the same name.
    const sameName = used.filter((u) => materials.find((m) => m.id === u.materialId)!.name === name);
    return {
      id: usage.materialId,
      label: sameName.length > 1 && colour ? `${name}, ${colour}` : name,
      note: sheetCount(usage.sheets),
    };
  });
  const [chosen, setChosen] = useState<string | null>(null);
  // The chosen material may no longer be part of the job.
  const selected = chosen === ALL || tabs.some((t) => t.id === chosen) ? chosen! : (tabs[0]?.id ?? ALL);
  const shown = selected === ALL ? used : used.filter((usage) => usage.materialId === selected);

  return (
    <>
      <UnplacedNotice unplaced={result.unplaced} order={order} />
      <div className="sheet-layout__summary">
        <p>
          <strong>{sheetCount(all.sheets)} in total</strong>, {percent(all.wastage)} wastage.
          {shown.length < used.length && (
            <span className="print-only"> This printout shows only {tabs.find((t) => t.id === selected)!.label}.</span>
          )}
        </p>
        <ProductLegend order={order} />
      </div>
      {used.length > 0 && (
        <Tabs
          label="Material" selected={selected} onSelect={setChosen}
          tabs={used.length > 1 ? [...tabs, { id: ALL, label: 'Show all', note: 'to print everything' }] : tabs}
        >
          {shown.map((usage) => (
            <MaterialSheets
              key={usage.materialId} usage={usage} order={order}
              sheets={result.sheets.filter((s) => s.materialId === usage.materialId)}
            />
          ))}
        </Tabs>
      )}
    </>
  );
}
