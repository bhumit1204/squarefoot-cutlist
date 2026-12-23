import { makeFaces, type Laminate, type PanelFaces } from '@squarefoot/core';
import { RecordSelect } from './RecordSelect';
import { SelectField } from './SelectField';

type Sides = 'none' | 'outer' | 'inner' | 'same' | 'different';
const SIDES: { value: Sides; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'outer', label: 'Outer side only' },
  { value: 'inner', label: 'Inner side only' },
  { value: 'same', label: 'Both sides, the same' },
  { value: 'different', label: 'Both sides, different' },
];

function sidesOf({ outer, inner }: PanelFaces): Sides {
  if (outer && inner) return outer === inner ? 'same' : 'different';
  return outer ? 'outer' : inner ? 'inner' : 'none';
}

/** Which sides get sunmica, and which one. Gives one to three fields, for a form grid. */
export function FacesField({ label, hint, value, laminates, onChange }: {
  label: string;
  hint?: string;
  value: PanelFaces;
  laminates: Laminate[];
  onChange: (faces: PanelFaces) => void;
}) {
  const sides = sidesOf(value);
  const { outer, inner } = value;

  const choose = (next: Sides) => {
    const first = outer ?? inner ?? laminates[0]?.id;
    const other = laminates.find((l) => l.id !== first)?.id;
    onChange({
      none: {},
      outer: makeFaces(first, undefined),
      inner: makeFaces(undefined, inner ?? first),
      same: makeFaces(first, first),
      different: makeFaces(first, inner && inner !== first ? inner : other),
    }[next]);
  };

  return (
    <>
      <SelectField
        label={label} value={sides} onChange={choose}
        hint={laminates.length === 0 ? 'Add a sunmica in Setup first' : hint}
        disabled={laminates.length === 0 && sides === 'none'}
        options={SIDES.filter((s) => s.value !== 'different' || laminates.length > 1 || sides === 'different')}
      />
      {sides === 'same' && <RecordSelect label={`${label}: which`} records={laminates} value={outer!} onChange={(id) => onChange(makeFaces(id, id))} />}
      {sides !== 'same' && outer && <RecordSelect label={`${label}: outer`} records={laminates} value={outer} onChange={(id) => onChange(makeFaces(id, inner))} />}
      {sides !== 'same' && inner && <RecordSelect label={`${label}: inner`} records={laminates} value={inner} onChange={(id) => onChange(makeFaces(outer, id))} />}
    </>
  );
}
