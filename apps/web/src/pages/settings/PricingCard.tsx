import type { Settings } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { useSettings } from '../../state/SettingsContext';
import { PERCENT, PRICE } from './limits';

const LABOUR_MODES: { value: Settings['labour']['mode']; label: string }[] = [
  { value: 'perSqft', label: 'Per sq.ft. of front area' },
  { value: 'perUnit', label: 'Per unit made' },
];

export function PricingCard() {
  const { settings, update } = useSettings();
  const { labour, margin, gst } = settings;

  return (
    <Card title="Labour, margin and GST" aside={<SampleBadge />}>
      <div className="form-grid">
        <SelectField label="Labour charged" options={LABOUR_MODES} value={labour.mode} onChange={(mode) => update({ labour: { ...labour, mode } })} />
        <NumberField
          label={`Labour rate (₹ per ${labour.mode === 'perSqft' ? 'sq.ft.' : 'unit'})`}
          {...PRICE} min={0} value={labour.rate} onChange={(rate) => update({ labour: { ...labour, rate } })}
        />
        <NumberField label="Margin (%)" hint="Added on top of cost" {...PERCENT} max={500_00} value={margin} onChange={(value) => update({ margin: value })} />
        <NumberField label="GST (%)" hint="Split into CGST and SGST within the state" {...PERCENT} value={gst} onChange={(value) => update({ gst: value })} />
      </div>
    </Card>
  );
}
