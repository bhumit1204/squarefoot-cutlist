import { setJobMaterials } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { useJob } from '../../state/JobContext';
import { newRecord } from '../../state/records';
import { lacksMaterial, MaterialFields } from './MaterialFields';
import './MaterialsCard.css';

/** The materials of the whole job. Shown as text, as they are rarely changed. */
export function MaterialsCard() {
  const { order, updateOrder } = useJob();
  const settings = order.settingsSnapshot;
  const { materials } = order;
  const [open, setOpen] = useState(false);
  if (!open && lacksMaterial(materials, settings)) setOpen(true);

  const nameOf = (id: string) => {
    const item = settings.materials.find((m) => m.id === id);
    return item && [item.name, item.colour].filter(Boolean).join(', ');
  };
  const bandOf = (id: string) => settings.edgeBands.find((b) => b.id === id)?.name;

  return (
    <Card
      title="Materials"
      aside={<Button aria-label={open ? 'Done with materials' : 'Change materials'} onClick={() => setOpen(!open)}>{open ? 'Done' : 'Change'}</Button>}
    >
      {open ? (
        <div className="form-grid">
          <MaterialFields
            value={materials} settings={settings}
            onChange={(changes) => updateOrder(setJobMaterials(order, changes, newRecord))}
          />
        </div>
      ) : (
        <dl className="materials-card__list">
          <dt>Carcass</dt>
          <dd>{nameOf(materials.carcassMaterialId)}</dd>
          <dt>Shutters</dt>
          <dd>{nameOf(materials.shutterMaterialId)}</dd>
          <dt>Back</dt>
          <dd>{nameOf(materials.backMaterialId)}</dd>
          <dt>Edge band</dt>
          <dd>{bandOf(materials.carcassEdgeBandId)}, shutters {bandOf(materials.shutterEdgeBandId)}</dd>
        </dl>
      )}
    </Card>
  );
}
