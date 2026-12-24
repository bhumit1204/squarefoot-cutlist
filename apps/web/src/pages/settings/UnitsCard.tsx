import { Card } from '../../components/Card';
import { Toggle } from '../../components/Toggle';
import { useSettings } from '../../state/SettingsContext';
import { UNITS } from '@squarefoot/core';

export function UnitsCard() {
  const { settings, update } = useSettings();
  return (
    <Card title="Measurements" description="Sizes are typed, shown and printed in this unit, in every job. Board, sunmica and edge band thicknesses stay in mm, as they are sold that way.">
      <Toggle label="Unit" value={settings.units} options={UNITS} onChange={(units) => update({ units })} />
    </Card>
  );
}
