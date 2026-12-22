import { setSizeAdjustment, sizeAdjustmentFor, type Panel } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { NumberField } from '../../components/NumberField';
import { RecordSelect } from '../../components/RecordSelect';
import { useJob } from '../../state/JobContext';

const LIMITS = { min: -100, max: 100 };

/** Makes every panel of one material longer, shorter, wider or narrower. */
export function AdjustDialog({ groups, onClose }: {
  groups: { materialId: string; panels: Panel[] }[];
  onClose: () => void;
}) {
  const { order, updateOrder } = useJob();
  const materials = order.settingsSnapshot.materials.filter((m) => groups.some((g) => g.materialId === m.id));
  const [materialId, setMaterialId] = useState(materials[0]?.id ?? '');
  const adjust = sizeAdjustmentFor(order, materialId);
  const isAdjusted = adjust.length !== 0 || adjust.width !== 0;
  const count = groups.find((g) => g.materialId === materialId)?.panels.reduce((n, p) => n + p.quantity, 0) ?? 0;

  const change = (changes: Partial<typeof adjust>) =>
    updateOrder(setSizeAdjustment(order, { materialId, ...adjust, ...changes }));

  return (
    <Dialog
      title="Adjust sizes"
      description="Adds to the size of every panel of one material, or takes off with a minus. The original sizes are kept, so 0 brings them back."
      onClose={onClose}
      actions={
        <>
          {isAdjusted && <Button onClick={() => change({ length: 0, width: 0 })}>Set back to 0</Button>}
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <RecordSelect label="Material" hint={`${count} panels in this job`} records={materials} value={materialId} onChange={setMaterialId} />
      {/* The key empties half-typed numbers when another material is chosen */}
      <div className="form-grid" key={materialId}>
        <NumberField label="Length (± mm)" hint="Such as -2 to make all 2 mm shorter" {...LIMITS} value={adjust.length} onChange={(length) => change({ length })} />
        <NumberField label="Width (± mm)" hint="0 for no change" {...LIMITS} value={adjust.width} onChange={(width) => change({ width })} />
      </div>
    </Dialog>
  );
}
