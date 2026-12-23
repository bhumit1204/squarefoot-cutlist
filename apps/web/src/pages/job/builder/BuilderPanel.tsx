import {
  pathTo, removeDivider, resizeSection, setDrawers, setFront, setRod, spaceEvenly,
  type CustomProduct, type Section, type SectionFront, type Settings,
} from '@squarefoot/core';
import { Button } from '../../../components/Button';
import { LengthField } from '../../../components/NumberField';
import { SelectField } from '../../../components/SelectField';
import { Stepper } from '../../../components/Stepper';
import { Switch } from '../../../components/Switch';
import { Toggle } from '../../../components/Toggle';
import { useUnits } from '../../../state/useUnits';
import type { Plan } from './plan';

export type Selection = { type: 'section'; id: string } | { type: 'divider'; splitId: string; index: number };

const SIZE = { min: 50, max: 6000 };

interface Props {
  product: CustomProduct;
  settings: Settings;
  plan: Plan;
  selected: Selection | null;
  onSelect: (selection: Selection | null) => void;
  onChange: (product: CustomProduct) => void;
}

/** Exact sizes and options for whatever is selected in the drawing. */
export function BuilderPanel(props: Props) {
  const { product, plan, selected } = props;
  // It may be gone after an undo.
  if (selected?.type === 'divider') {
    const divider = plan.dividers.find((d) => d.splitId === selected.splitId && d.index === selected.index);
    if (divider) return <DividerPanel {...props} splitId={selected.splitId} index={selected.index} upright={divider.kind === 'partition'} />;
  }
  if (selected?.type === 'section') {
    const path = pathTo(product.options.root, selected.id);
    if (path.length > 0) return <SectionPanel key={selected.id} {...props} path={path} />;
  }
  return <p className="builder__help">Tap an opening, shelf or partition in the drawing to set its exact size.</p>;
}

function DividerPanel({ product, settings, plan, splitId, index, upright, onSelect, onChange }: Props & { splitId: string; index: number; upright: boolean }) {
  const { sections } = pathTo(product.options.root, splitId).at(-1)!.split!;
  const [before, after] = [sections[index]!.id, sections[index + 1]!.id];
  const side = upright ? 'width' : 'height';
  const field = (label: string, id: string) => (
    <LengthField key={`${id} ${label}`} label={label} {...SIZE} value={plan.sections.get(id)![side]} onChange={(size) => onChange(resizeSection(product, settings, id, size))} />
  );
  return (
    <section className="builder__panel" aria-label={upright ? 'Partition' : 'Shelf'}>
      <h3>{upright ? 'Partition' : 'Shelf'}</h3>
      <div className="form-grid">
        {field(upright ? 'Space on the left' : 'Space above', before)}
        {/* Sizes are always taken from or given to the next section, so the first of two stays free. */}
        {index === sections.length - 2 && field(upright ? 'Space on the right' : 'Space below', after)}
      </div>
      <div className="row">
        <Button onClick={() => onChange(spaceEvenly(product, splitId))}>Space evenly</Button>
        <Button
          onClick={() => {
            onSelect(null);
            onChange(removeDivider(product, settings, splitId, index));
          }}
        >
          Take out
        </Button>
      </div>
    </section>
  );
}

function SectionPanel({ product, settings, plan, path, onSelect, onChange }: Props & { path: Section[] }) {
  const units = useUnits();
  const section = path.at(-1)!;
  const area = plan.sections.get(section.id)!;
  const covering = path.find((s) => s.front);

  /** The section that gives this one its width or height, if it isn't the whole unit. */
  const sizedBy = (into: 'columns' | 'rows') => path.findLast((s, i) => path[i - 1]?.split?.into === into && s);
  const [column, row] = [sizedBy('columns'), sizedBy('rows')];

  const setDoors = (front: SectionFront) => onChange(setFront(product, covering!.id, front));
  const cover = (id: string) => {
    onSelect({ type: 'section', id });
    onChange(setFront(setFront(product, covering!.id, undefined), id, covering!.front));
  };
  const sizeOf = (id: string) => {
    const { width, height } = plan.sections.get(id)!;
    return units.sizesWithUnit(width, height);
  };

  return (
    <section className="builder__panel" aria-label="Opening">
      <h3>{section.split ? 'Openings' : 'Opening'}, {units.sizesWithUnit(area.width, area.height)}</h3>
      {(column || row) && (
        <div className="form-grid">
          {column && <LengthField label="Clear width" {...SIZE} value={plan.sections.get(column.id)!.width} onChange={(size) => onChange(resizeSection(product, settings, column.id, size))} />}
          {row && <LengthField label="Clear height" {...SIZE} value={plan.sections.get(row.id)!.height} onChange={(size) => onChange(resizeSection(product, settings, row.id, size))} />}
        </div>
      )}
      {!section.split && (
        <div className="builder__choices">
          <Stepper label="Drawers" min={0} max={10} value={section.drawers ?? 0} onChange={(count) => onChange(setDrawers(product, settings, section.id, count))} />
          <Switch label="Hanging rod" checked={section.rod ?? false} onChange={(rod) => onChange(setRod(product, section.id, rod))} />
        </div>
      )}
      {covering?.front && (
        <>
          <h3>{covering.front.kind === 'hinged' ? 'Hinged door' : 'Sliding doors'}{section.drawers ? ', with the drawers behind it' : ''}</h3>
          <div className="builder__choices">
            {covering.front.kind === 'hinged' ? (
              <>
                <Stepper label="Doors" min={1} max={2} value={covering.front.doors} onChange={(n) => setDoors({ kind: 'hinged', doors: n === 1 ? 1 : 2 })} />
                {covering.front.doors === 1 && (
                  <Toggle
                    label="Hinges on the" value={covering.front.hinge ?? 'left'}
                    options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]}
                    onChange={(hinge) => setDoors({ kind: 'hinged', doors: 1, hinge })}
                  />
                )}
              </>
            ) : (
              <Stepper label="Doors" min={2} max={3} value={covering.front.doors} onChange={(n) => setDoors({ kind: 'sliding', doors: n === 2 ? 2 : 3 })} />
            )}
          </div>
          {path.length > 1 && (
            <SelectField
              label="Covers" value={covering.id} onChange={cover}
              options={path.map((s, i) => ({
                value: s.id,
                label: `${i === 0 ? 'The whole unit' : s.split ? 'These openings' : 'Only this opening'}, ${sizeOf(s.id)}`,
              }))}
            />
          )}
          <div><Button onClick={() => onChange(setFront(product, covering.id, undefined))}>Take the {covering.front.kind === 'hinged' && covering.front.doors === 1 ? 'door' : 'doors'} off</Button></div>
        </>
      )}
    </section>
  );
}
