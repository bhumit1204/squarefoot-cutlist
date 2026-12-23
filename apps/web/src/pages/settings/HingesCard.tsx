import type { HingeStep } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { LengthField, NumberField } from '../../components/NumberField';
import { useUnits } from '../../state/useUnits';
import { useSettings } from '../../state/SettingsContext';
import { DeleteButton } from '../../components/DeleteButton';
import './HingesCard.css';

const columns = (unit: string): Column[] => [
  { label: `Door height up to (${unit})`, numeric: true },
  { label: 'Hinges per door', numeric: true },
  { label: 'Actions', size: 'narrow', hideLabel: true },
];
const HINGES = { min: 1, max: 20 };
const MAX_DOOR = 10_000;

export function HingesCard() {
  const { settings, update } = useSettings();
  const { label: unit, size, withUnit } = useUnits();
  const { hingeSteps: steps, hingesAboveLastStep } = settings.rules;
  const lastHeight = steps.at(-1)!.upTo;

  const save = (hingeSteps: HingeStep[]) => update({ rules: { ...settings.rules, hingeSteps } });
  const change = (index: number, changes: Partial<HingeStep>) =>
    save(steps.map((step, i) => (i === index ? { ...step, ...changes } : step)));

  return (
    <Card title="Hinges per door" aside={<SampleBadge />}>
      <DataTable caption="Hinges per door, by door height" columns={columns(unit)}>
        {steps.map((step, i) => (
          // Steps have no id. Including the count redraws all rows when one is added or deleted.
          <tr key={`${steps.length}-${i}`}>
            <td>
              {/* Each height must stay between its neighbours, as the first match is used. */}
              <LengthField
                label={`Step ${i + 1}: door height up to`} hideLabel
                min={(steps[i - 1]?.upTo ?? 0) + 1} max={(steps[i + 1]?.upTo ?? MAX_DOOR) - 1}
                value={step.upTo} onChange={(upTo) => change(i, { upTo })}
              />
            </td>
            <td><NumberField label={`Step ${i + 1}: hinges`} hideLabel {...HINGES} value={step.count} onChange={(count) => change(i, { count })} /></td>
            <td><DeleteButton name={`step up to ${withUnit(step.upTo)}`} keepReason={steps.length === 1 && 'At least one step is needed'} onClick={() => save(steps.filter((_, n) => n !== i))} /></td>
          </tr>
        ))}
        <tr>
          <td className="hinges-card__rest">Taller than {size(lastHeight)}</td>
          <td><NumberField label="Hinges for taller doors" hideLabel {...HINGES} value={hingesAboveLastStep} onChange={(count) => update({ rules: { ...settings.rules, hingesAboveLastStep: count } })} /></td>
          <td />
        </tr>
      </DataTable>
      <Button
        disabled={lastHeight + 300 >= MAX_DOOR}
        onClick={() => save([...steps, { upTo: lastHeight + 300, count: hingesAboveLastStep }])}
      >
        Add step
      </Button>
    </Card>
  );
}
