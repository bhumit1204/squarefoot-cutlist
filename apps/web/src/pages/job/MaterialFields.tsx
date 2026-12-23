import type { BoardRole, MaterialSet, Settings } from '@squarefoot/core';
import { Button } from '../../components/Button';
import { FacesField } from '../../components/FacesField';
import { RecordSelect } from '../../components/RecordSelect';

type IdField = Exclude<keyof MaterialSet, 'finish'>;
const FIELDS: { key: IdField; label: string; list: 'materials' | 'edgeBands' }[] = [
  { key: 'carcassMaterialId', label: 'Carcass material', list: 'materials' },
  { key: 'shutterMaterialId', label: 'Shutter material', list: 'materials' },
  { key: 'backMaterialId', label: 'Back material', list: 'materials' },
  { key: 'carcassEdgeBandId', label: 'Carcass edge band', list: 'edgeBands' },
  { key: 'shutterEdgeBandId', label: 'Shutter edge band', list: 'edgeBands' },
];
const ROLES: { role: BoardRole; label: string }[] = [
  { role: 'shutter', label: 'Sunmica on shutters' },
  { role: 'carcass', label: 'Sunmica on carcass' },
  { role: 'back', label: 'Sunmica on back' },
];

/** True if something in the set was deleted in Setup, so that a new choice is needed. */
export const lacksMaterial = (set: MaterialSet, settings: Settings) =>
  FIELDS.some(({ key, list }) => !settings[list].some((item) => item.id === set[key])) ||
  Object.values(set.finish ?? {}).some(({ outer, inner }) =>
    [outer, inner].some((id) => id && !settings.laminates.some((l) => l.id === id)));

/** For the job, or for a product with materials of its own. */
export function MaterialFields({ value, settings, onChange }: {
  value: MaterialSet;
  settings: Settings;
  onChange: (changes: Partial<MaterialSet>) => void;
}) {
  const finish = value.finish ?? {};
  const shutter = finish.shutter ?? {};
  const isEverywhere = ROLES.every(({ role }) =>
    finish[role]?.outer === shutter.outer && finish[role]?.inner === shutter.inner);

  return (
    <>
      <div className="form-grid">
        {FIELDS.map(({ key, label, list }) => (
          <RecordSelect key={key} label={label} records={settings[list]} value={value[key]} onChange={(id) => onChange({ [key]: id })} />
        ))}
      </div>
      {ROLES.map(({ role, label }) => (
        <div key={role} className="form-grid">
          <FacesField
            label={label} laminates={settings.laminates} value={finish[role] ?? {}}
            onChange={(faces) => onChange({ finish: { ...finish, [role]: faces } })}
          />
        </div>
      ))}
      {(shutter.outer || shutter.inner) && !isEverywhere && (
        <div><Button onClick={() => onChange({ finish: { shutter, carcass: shutter, back: shutter } })}>Same sunmica on all panels</Button></div>
      )}
    </>
  );
}
