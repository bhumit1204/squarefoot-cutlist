import {
  clearPanelEdits, editPanel, removePanel, type GrainDirection, type Panel, type PanelChanges, type PanelEdges,
} from '@squarefoot/core';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { NumberField } from '../../components/NumberField';
import { RecordSelect } from '../../components/RecordSelect';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useJob } from '../../state/JobContext';
import { newRecord } from '../../state/records';
import { EdgeDiagram } from './EdgeDiagram';

const SIZE = { min: 1, max: 10_000 };
const GRAIN: { value: GrainDirection; label: string }[] = [
  { value: 'length', label: 'Along the length' },
  { value: 'width', label: 'Along the width' },
  { value: 'none', label: 'No grain, can be turned' },
];
const EDGES: { side: keyof PanelEdges; label: string }[] = [
  { side: 'l1', label: 'Top (length)' },
  { side: 'l2', label: 'Bottom (length)' },
  { side: 'w1', label: 'Left (width)' },
  { side: 'w2', label: 'Right (width)' },
];

/** @param panel as shown in the cut list, with any size adjustment included */
export function PanelDialog({ panel, isNew, onClose }: { panel: Panel; isNew: boolean; onClose: () => void }) {
  const { order, updateOrder } = useJob();
  const { materials, edgeBands } = order.settingsSnapshot;
  const product = order.products.find((p) => p.id === panel.productId);
  const plainBoard = materials.find((m) => m.id === panel.materialId)?.hasGrain === false;

  const change = (changes: PanelChanges) => updateOrder(editPanel(order, panel, changes, newRecord));
  const changeEdge = (side: keyof PanelEdges, id: string) => {
    const { [side]: _, ...others } = panel.edges;
    change({ edges: id ? { ...others, [side]: id } : others });
  };
  const remove = () => {
    if (!window.confirm(`Delete ${panel.name} from the cut list?`)) return;
    updateOrder(removePanel(order, panel, newRecord));
    onClose();
  };
  const undo = () => {
    updateOrder(clearPanelEdits(order, product!.id, (_, key) => key === panel.partKey, newRecord));
    onClose();
  };

  return (
    <Dialog
      title={isNew ? 'Add panel' : `Edit ${panel.name}`}
      description={product ? `From ${product.name}. Its material is set on the Job screen.` : undefined}
      onClose={onClose}
      actions={
        <>
          <Button onClick={remove}>Delete</Button>
          {panel.source === 'edited' && <Button onClick={undo}>Undo edits</Button>}
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextField label="Name" required selectOnMount={isNew} value={panel.name} onChange={(name) => change({ name })} />
        {!product && (
          <RecordSelect label="Material" records={materials} value={panel.materialId} onChange={(materialId) => change({ materialId })} />
        )}
        <NumberField label="Length (mm)" hint="Finished size" {...SIZE} value={panel.length} onChange={(length) => change({ length })} />
        <NumberField label="Width (mm)" hint="Finished size" {...SIZE} value={panel.width} onChange={(width) => change({ width })} />
        <NumberField label="Quantity" hint={product && product.quantity > 1 ? `For all ${product.quantity} units` : undefined} {...SIZE} value={panel.quantity} onChange={(quantity) => change({ quantity })} />
        <SelectField
          label="Grain" options={GRAIN} disabled={plainBoard}
          hint={plainBoard ? 'This material has no grain' : undefined}
          value={plainBoard ? 'none' : panel.grain} onChange={(grain) => change({ grain })}
        />
      </div>
      <div className="stack">
        <div className="row">
          <h3>Edge band</h3>
          <EdgeDiagram edges={panel.edges} edgeBands={edgeBands} />
        </div>
        <div className="form-grid">
          {EDGES.map(({ side, label }) => (
            <RecordSelect key={side} label={label} records={edgeBands} noneLabel="None" value={panel.edges[side] ?? ''} onChange={(id) => changeEdge(side, id)} />
          ))}
        </div>
      </div>
    </Dialog>
  );
}
