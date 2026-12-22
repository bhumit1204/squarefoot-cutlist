import type { MaterialSet, Settings } from '@squarefoot/core';
import { RecordSelect } from '../../components/RecordSelect';

const FIELDS: { key: keyof MaterialSet; label: string; list: 'materials' | 'edgeBands' }[] = [
  { key: 'carcassMaterialId', label: 'Carcass material', list: 'materials' },
  { key: 'shutterMaterialId', label: 'Shutter material', list: 'materials' },
  { key: 'backMaterialId', label: 'Back material', list: 'materials' },
  { key: 'carcassEdgeBandId', label: 'Carcass edge band', list: 'edgeBands' },
  { key: 'shutterEdgeBandId', label: 'Shutter edge band', list: 'edgeBands' },
];

/** True if something in the set was deleted in Setup, so that a new choice is needed. */
export const lacksMaterial = (set: MaterialSet, settings: Settings) =>
  FIELDS.some(({ key, list }) => !settings[list].some((item) => item.id === set[key]));

/** For the job, or for a product with materials of its own. */
export function MaterialFields({ value, settings, onChange }: {
  value: MaterialSet;
  settings: Settings;
  onChange: (changes: Partial<MaterialSet>) => void;
}) {
  return FIELDS.map(({ key, label, list }) => (
    <RecordSelect key={key} label={label} records={settings[list]} value={value[key]} onChange={(id) => onChange({ [key]: id })} />
  ));
}
