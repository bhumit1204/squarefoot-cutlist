import { setJobMaterials, type PanelFaces } from '@squarefoot/core';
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
  const bandOf = (id: string) => {
    const band = settings.edgeBands.find((b) => b.id === id);
    return band && [band.name, band.colour].filter(Boolean).join(', ');
  };
  const laminateOf = (id: string | undefined) => {
    const item = settings.laminates.find((l) => l.id === id);
    return item && [item.name, item.colour].filter(Boolean).join(', ');
  };
  const facesText = ({ outer, inner }: PanelFaces) => {
    if (outer && outer === inner) return `${laminateOf(outer)}, both sides`;
    return [outer && `${laminateOf(outer)}, outer side`, inner && `${laminateOf(inner)}, inner side`].filter(Boolean).join('; ');
  };
  const finishes = ([['Shutters', 'shutter'], ['Carcass', 'carcass'], ['Back', 'back']] as const).flatMap(([label, role]) => {
    const text = facesText(materials.finish?.[role] ?? {});
    return text ? [`${label}: ${text}`] : [];
  });

  return (
    <Card
      title="Materials"
      aside={<Button aria-label={open ? 'Done with materials' : 'Change materials'} onClick={() => setOpen(!open)}>{open ? 'Done' : 'Change'}</Button>}
    >
      {open ? (
        <div className="stack">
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
          <dt>Sunmica</dt>
          <dd>{finishes.length === 0 ? 'None' : finishes.map((text) => <div key={text}>{text}</div>)}</dd>
        </dl>
      )}
    </Card>
  );
}
