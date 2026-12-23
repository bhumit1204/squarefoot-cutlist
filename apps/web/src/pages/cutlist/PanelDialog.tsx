import {
  clearPanelEdits, editPanel, hasGrain, joinPieces, orderToCut, piecesPerUnit, removePanel, separatePieces,
  type GrainDirection, type Panel, type PanelChanges, type PanelEdges,
} from '@squarefoot/core';
import { useMemo } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { FacesField } from '../../components/FacesField';
import { LengthField, NumberField } from '../../components/NumberField';
import { RecordSelect } from '../../components/RecordSelect';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { Lazy3D } from '../../components/view3d/Lazy3D';
import { partPieceIds } from '../../components/view3d/pieceIds';
import { useJob } from '../../state/JobContext';
import { newRecord } from '../../state/records';
import { EdgeDiagram } from './EdgeDiagram';
import './PanelDialog.css';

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

interface Props {
  /** As shown in the cut list, with any size adjustment included. */
  panel: Panel;
  isNew: boolean;
  onClose: () => void;
}

export function PanelDialog({ panel, isNew, onClose }: Props) {
  const { order, updateOrder } = useJob();
  const settings = order.settingsSnapshot;
  const { materials, laminates, edgeBands } = settings;
  const isManual = panel.productId === null;
  /** The product it is part of, or was added for. */
  const productId = panel.productId ?? panel.belongsTo?.productId;
  const partKey = panel.partKey ?? panel.belongsTo?.partKey ?? null;
  const product = order.products.find((p) => p.id === productId);
  const parts = orderToCut(order).panels.filter((p) => p.productId !== null && p.productId === productId);
  const canTurnAnyway = !hasGrain(panel, settings);

  const [group, piece] = panel.partKey?.split('#') ?? [];
  const isSeparate = piece !== undefined;
  const pieces = product && !isManual ? piecesPerUnit(product, settings, panel.partKey!) : 1;
  const hasTypedQuantity = product?.panelEdits?.[group ?? '']?.quantity !== undefined;
  const onlyListedSeparately = isSeparate && !product?.panelEdits?.[panel.partKey!];

  const change = (changes: PanelChanges) => updateOrder(editPanel(order, panel, changes, newRecord));
  const changeEdge = (side: keyof PanelEdges, id: string) => {
    const { [side]: _, ...others } = panel.edges;
    change({ edges: id ? { ...others, [side]: id } : others });
  };
  /** A panel added for a part starts as a copy of it. */
  const choosePart = (key: string) => {
    const part = parts.find((p) => p.partKey === key);
    const belongsTo = { productId: productId!, partKey: key || null };
    if (!part) return change({ belongsTo });
    const { name, length, width, materialId, grain, edges, faces = {} } = part;
    updateOrder(editPanel(order, { ...panel, materialId }, { belongsTo, name, length, width, materialId, grain, edges, faces }, newRecord));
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
  const separate = () => {
    updateOrder(separatePieces(order, panel, newRecord));
    onClose();
  };
  const join = () => {
    updateOrder(joinPieces(order, panel, newRecord));
    onClose();
  };

  const shown = useMemo(() => (product ? [product] : []), [product]);
  const highlighted = useMemo(
    () => (product && partKey ? new Set(partPieceIds(product, settings, partKey)) : undefined),
    [product, partKey, settings],
  );

  return (
    <Dialog
      wide={Boolean(product)}
      title={isNew ? 'Add panel' : `Edit ${panel.name}`}
      description={!isManual && product ? `From ${product.name}.` : undefined}
      onClose={onClose}
      actions={
        <>
          <Button onClick={remove}>Delete</Button>
          {panel.source === 'edited' && !onlyListedSeparately && <Button onClick={undo}>Undo edits</Button>}
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className={product && 'panel-dialog'}>
        <div className="stack">
          {isManual && order.products.length > 0 && (
            <div className="form-grid">
              <SelectField
                label="For which product" value={product?.id ?? ''}
                options={[{ value: '', label: 'Not for a product' }, ...order.products.map((p) => ({ value: p.id, label: p.name }))]}
                onChange={(id) => change({ belongsTo: id ? { productId: id, partKey: null } : undefined })}
              />
              {product && (
                <SelectField
                  label="Which part" hint="Copies its size and materials" value={parts.some((p) => p.partKey === partKey) ? partKey! : ''}
                  options={[{ value: '', label: 'Another part' }, ...parts.map((p) => ({ value: p.partKey!, label: p.name }))]}
                  onChange={choosePart}
                />
              )}
            </div>
          )}
          <div className="form-grid">
            {/* The key shows the name of a part that was just chosen */}
            <TextField key={partKey} label="Name" required selectOnMount={isNew} value={panel.name} onChange={(name) => change({ name })} />
            <RecordSelect label="Board" records={materials} value={panel.materialId} onChange={(materialId) => change({ materialId })} />
            <LengthField label="Length" hint="Finished size" {...SIZE} value={panel.length} onChange={(length) => change({ length })} />
            <LengthField label="Width" hint="Finished size" {...SIZE} value={panel.width} onChange={(width) => change({ width })} />
            <NumberField label="Quantity" hint={!isManual && product && product.quantity > 1 ? `For all ${product.quantity} units` : undefined} {...SIZE} value={panel.quantity} onChange={(quantity) => change({ quantity })} />
            <SelectField
              label="Grain" options={GRAIN} disabled={canTurnAnyway}
              hint={canTurnAnyway ? 'This material has no grain' : undefined}
              value={canTurnAnyway ? 'none' : panel.grain} onChange={(grain) => change({ grain })}
            />
          </div>
          <div className="form-grid">
            <FacesField label="Sunmica" laminates={laminates} value={panel.faces ?? {}} onChange={(faces) => change({ faces })} />
          </div>
          <div className="stack panel-dialog__edges">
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
          {pieces > 1 && !hasTypedQuantity && (
            <p className="panel-dialog__pieces">
              This changes all {pieces} pieces in each unit. <Button onClick={separate}>List each piece separately</Button>
            </p>
          )}
          {isSeparate && (
            <p className="panel-dialog__pieces">
              This is piece {piece} of a part. <Button onClick={join}>List them together again</Button>
            </p>
          )}
        </div>
        {product && (
          <div className="panel-dialog__view">
            <Lazy3D
              products={shown} settings={settings} highlighted={highlighted}
              label={partKey ? `${product.name}, with ${panel.name} highlighted` : product.name}
            />
            <p className="panel-dialog__caption">
              {partKey ? `${isManual ? 'Goes with this part of' : 'This part in'} ${product.name}` : `Choose a part to see where it is in ${product.name}`}
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
