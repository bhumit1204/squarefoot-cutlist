import type { BackMethod, CuttingRules } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { Checkbox } from '../../components/Checkbox';
import { NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { useSettings } from '../../state/SettingsContext';
import { SMALL_GAP } from './limits';

const BACK_METHODS: { value: BackMethod; label: string }[] = [
  { value: 'groove', label: 'In a groove' },
  { value: 'overlay', label: 'Fixed behind the carcass' },
  { value: 'inset', label: 'Between the panels' },
];

/** The rules that are plain numbers. */
type NumberRule = {
  [K in keyof CuttingRules]: CuttingRules[K] extends number ? K : never;
}[keyof CuttingRules];

export function RulesCard() {
  const { settings, update } = useSettings();
  const { rules } = settings;
  const change = (changes: Partial<CuttingRules>) => update({ rules: { ...rules, ...changes } });

  const mm = (rule: NumberRule, label: string, hint: string, limits = SMALL_GAP) => (
    <NumberField
      label={`${label} (mm)`} hint={hint} {...limits}
      value={rules[rule]} onChange={(value) => change({ [rule]: value })}
    />
  );

  return (
    <>
      <Card title="Cutting" aside={<SampleBadge />}>
        <div className="form-grid">
          {mm('kerf', 'Blade width (kerf)', 'Lost at every cut', { min: 0, max: 20 })}
          {mm('edgeTrim', 'Sheet edge trim', 'Taken off each side of a new sheet')}
          {mm('minOffcutLength', 'Smallest offcut length', 'Smaller leftovers count as waste', { min: 1, max: 10_000 })}
          {mm('minOffcutWidth', 'Smallest offcut width', 'Smaller leftovers count as waste', { min: 1, max: 10_000 })}
        </div>
        <div className="row">
          <Checkbox
            label="Take the edge band thickness off the cut size"
            checked={rules.deductEdgeBand}
            onChange={(deductEdgeBand) => change({ deductEdgeBand })}
          />
          <Checkbox
            label="Let shelves lie across the grain, which can save sheets"
            checked={rules.shelvesCanTurn}
            onChange={(shelvesCanTurn) => change({ shelvesCanTurn })}
          />
        </div>
      </Card>
      <Card title="Fitting" aside={<SampleBadge />}>
        <div className="form-grid">
          {mm('doorGap', 'Door gap', 'Around and between doors', { min: 0, max: 20 })}
          {mm('shelfClearance', 'Shelf clearance', 'Taken off the shelf width in total', { min: 0, max: 20 })}
          {mm('shelfSetback', 'Shelf setback', 'From the front of the carcass')}
          {mm('plinthHeight', 'Plinth height', 'Wardrobe. 0 for no plinth', { min: 0, max: 300 })}
          {mm('railWidth', 'Top rail width', 'Kitchen base cabinet', { min: 20, max: 300 })}
        </div>
      </Card>
      <Card title="Back panel" aside={<SampleBadge />}>
        <div className="form-grid">
          <SelectField
            label="Method" options={BACK_METHODS}
            value={rules.backMethod} onChange={(backMethod) => change({ backMethod })}
          />
          {mm('backClearance', 'Clearance', 'Taken off each side length in total', { min: 0, max: 20 })}
          {rules.backMethod === 'groove' && (
            <>
              {mm('grooveDepth', 'Groove depth', 'Into the side panels', { min: 1, max: 50 })}
              {mm('grooveSetback', 'Groove setback', 'From the rear of the carcass')}
            </>
          )}
        </div>
      </Card>
    </>
  );
}
