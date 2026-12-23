import type { HardwareItem, HardwareKind } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';
import { DeleteButton } from '../../components/DeleteButton';
import { PRICE } from './limits';
import { useListEditor } from './useListEditor';

const COLUMNS: Column[] = [
  { label: 'Name', size: 'wide' },
  { label: 'Type' },
  { label: 'Priced per' },
  { label: 'Price (₹)', numeric: true },
  { label: 'Actions', size: 'narrow', hideLabel: true },
];

const KINDS: { value: HardwareKind; label: string }[] = [
  { value: 'hinge', label: 'Hinge' },
  { value: 'handle', label: 'Handle' },
  { value: 'channel', label: 'Channel' },
  { value: 'rod', label: 'Hanging rod' },
  { value: 'sliding', label: 'Sliding door fitting' },
  { value: 'other', label: 'Other' },
];
const PRICED_PER: { value: HardwareItem['pricedPer']; label: string }[] = [
  { value: 'piece', label: 'Piece' },
  { value: 'metre', label: 'Metre' },
];

/** The product templates use these, so one of each must stay. */
const NEEDED: HardwareKind[] = ['hinge', 'handle', 'rod', 'channel', 'sliding'];
/** Only these have a length, so only these can be priced per metre. */
const HAS_LENGTH: HardwareKind[] = ['rod', 'other'];

export function HardwareCard() {
  const { settings, update } = useSettings();
  const { hardware } = settings;
  const editor = useListEditor(hardware, (next) => update({ hardware: next }));

  const isLastNeeded = (item: HardwareItem) =>
    NEEDED.includes(item.kind) && hardware.filter((h) => h.kind === item.kind).length === 1;

  return (
    <Card
      title="Hardware"
      description="The products add hinges, handles, hanging rods, drawer channels and sliding door fittings by themselves. Other items are added to a job by hand."
      aside={<SampleBadge />}
    >
      <DataTable caption="Hardware" columns={COLUMNS}>
        {hardware.map((h) => (
          <tr key={h.id}>
            <td><TextField label="Name" hideLabel required selectOnMount={h.id === editor.addedId} value={h.name} onChange={(name) => editor.change(h.id, { name })} /></td>
            <td>
              <SelectField
                label={`${h.name}: type`} hideLabel options={KINDS} value={h.kind}
                disabled={isLastNeeded(h)}
                onChange={(kind) => editor.change(h.id, {
                  kind, pricedPer: HAS_LENGTH.includes(kind) ? h.pricedPer : 'piece',
                })}
              />
            </td>
            <td><SelectField label={`${h.name}: priced per`} hideLabel options={PRICED_PER} value={h.pricedPer} disabled={!HAS_LENGTH.includes(h.kind)} onChange={(pricedPer) => editor.change(h.id, { pricedPer })} /></td>
            <td><NumberField label={`${h.name}: price in rupees`} hideLabel {...PRICE} value={h.price} onChange={(price) => editor.change(h.id, { price })} /></td>
            <td><DeleteButton name={h.name} keepReason={isLastNeeded(h) && 'The products need at least one of this type'} onClick={() => editor.remove(h)} /></td>
          </tr>
        ))}
      </DataTable>
      <Button onClick={() => editor.add({ name: 'New item', kind: 'other', pricedPer: 'piece', price: 0 })}>
        Add hardware
      </Button>
    </Card>
  );
}
