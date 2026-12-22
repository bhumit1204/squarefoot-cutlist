import { sheetUsage, type OptimizeResult, type Order } from '@squarefoot/core';
import { EmptyState } from '../components/EmptyState';
import { Notice, SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { UnplacedNotice } from '../components/UnplacedNotice';
import { percent } from '../format';
import { useJob } from '../state/JobContext';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { MaterialSheets } from './sheets/MaterialSheets';
import { ProductLegend } from './sheets/ProductLegend';
import './SheetLayoutPage.css';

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
  const all = sheetUsage(result.sheets, order.settingsSnapshot.materials);
  return (
    <>
      <UnplacedNotice unplaced={result.unplaced} order={order} />
      <div className="sheet-layout__summary">
        <p>
          <strong>{all.sheets} {all.sheets === 1 ? 'sheet' : 'sheets'} in total</strong>, {percent(all.wastage)} wastage.
        </p>
        <ProductLegend order={order} />
      </div>
      {result.perMaterial.map((usage) => (
        <MaterialSheets
          key={usage.materialId} usage={usage} order={order}
          sheets={result.sheets.filter((s) => s.materialId === usage.materialId)}
        />
      ))}
    </>
  );
}
