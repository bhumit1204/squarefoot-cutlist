import {
  clearPanelEdits, edgeBandLengths, groupByMaterial, orderToCut, type Panel, type PanelEdit,
} from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { OpenJobHere } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { StatCard } from '../components/StatCard';
import { Switch } from '../components/Switch';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useUnits } from '../state/useUnits';
import { newRecord } from '../state/records';
import { AdjustDialog } from './cutlist/AdjustDialog';
import { EdgeBandCard } from './cutlist/EdgeBandCard';
import { LaminateCard } from './cutlist/LaminateCard';
import { MaterialGroup } from './cutlist/MaterialGroup';
import { PanelDialog } from './cutlist/PanelDialog';
import './CutListPage.css';

const isRemoved = (edit: PanelEdit) => edit.removed === true;

export function CutListPage() {
  const { customers, order, updateOrder } = useJob();
  const { can } = useSession();
  const { unit } = useUnits();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [open, setOpen] = useState<{ id: string; isNew: boolean } | null>(null);
  const customer = customers.find((c) => c.id === order.customerId);

  const { panels } = orderToCut(order);
  const groups = groupByMaterial(panels);
  const openPanel = panels.find((p) => p.id === open?.id);
  const edgeBand = edgeBandLengths(panels).reduce((sum, band) => sum + band.length, 0);

  const addPanel = () => {
    const product = order.products.at(-1);
    const material = order.settingsSnapshot.materials.find((m) => m.id === order.materials.carcassMaterialId)
      ?? order.settingsSnapshot.materials[0]!;
    const panel: Panel = {
      ...newRecord(), productId: null, partKey: null, name: 'New panel', length: 600, width: 400,
      thickness: material.thickness, materialId: material.id, quantity: 1, grain: 'length', edges: {},
      source: 'manual', ...(product && { belongsTo: { productId: product.id, partKey: null } }),
    };
    updateOrder({ panels: [...order.panels, panel] });
    setOpen({ id: panel.id, isNew: true });
  };

  return (
    <>
      <PageHeader
        title="Cut list"
        description={`Job ${order.number}${customer ? `, ${customer.name}` : ''}. Worked out from the products. Sizes in ${unit === 'inch' ? 'inches' : unit === 'feet' ? 'feet and inches' : unit}.`}
        actions={
          <>
            <OpenJobHere />
            {panels.length > 0 && <PrintButton />}
            {editing && panels.length > 0 && <Button onClick={() => setAdjusting(true)}>Adjust sizes</Button>}
            {editing && <Button onClick={addPanel}>Add panel</Button>}
            <Switch label="Edit mode" checked={editing} onChange={setEditing} />
          </>
        }
      />
      <SettingsChangedNotice />
      <ProblemsNotice />
      {order.products.map((product) => {
        const removed = Object.values(product.panelEdits ?? {}).filter(isRemoved).length;
        return removed > 0 && (
          <Notice
            key={product.id} tone="warning"
            action={editing && <Button onClick={() => updateOrder(clearPanelEdits(order, product.id, isRemoved, newRecord))}>Put back</Button>}
          >
            {removed === 1 ? '1 part' : `${removed} parts`} of {product.name} deleted from this list.
          </Notice>
        );
      })}
      {panels.length === 0 ? (
        <EmptyState title="No panels yet">{can('jobs') ? 'Add a product on the Job screen' : 'Open another job'}, or switch on Edit mode to add a panel.</EmptyState>
      ) : (
        <>
          <div className="card-grid">
            <StatCard label="Panels to cut" icon="panels" tone="blue" value={String(panels.reduce((n, p) => n + p.quantity, 0))} />
            <StatCard label="Materials" icon="materials" tone="violet" value={String(groups.length)} />
            <StatCard label="Edge band" icon="edgeBand" tone="green" value={`${(edgeBand / 1000).toFixed(2)} m`} />
          </div>
          <p className="cut-list__key">
            Length and width are finished sizes. Cut size allows for the edge band. The small
            drawings show which edges are banded, with the length running left to right.
            {editing && <span className="no-print"> Click a panel to change its board, sunmica, edge band or size.</span>}
          </p>
          {groups.map((group) => (
            <MaterialGroup key={group.materialId} {...group} onEdit={editing ? (panel) => setOpen({ id: panel.id, isNew: false }) : undefined} />
          ))}
          <LaminateCard panels={panels} />
          <EdgeBandCard panels={panels} />
        </>
      )}
      {adjusting && <AdjustDialog groups={groups} onClose={() => setAdjusting(false)} />}
      {open && openPanel && (
        <PanelDialog key={open.id} panel={openPanel} isNew={open.isNew} onClose={() => setOpen(null)} />
      )}
    </>
  );
}
