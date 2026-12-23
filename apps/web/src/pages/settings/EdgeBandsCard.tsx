import { SampleBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { NumberField } from '../../components/NumberField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';
import { DeleteButton } from '../../components/DeleteButton';
import { BAND_THICKNESS, PRICE } from './limits';
import { useListEditor } from './useListEditor';

const COLUMNS: Column[] = [
  { label: 'Name', size: 'wide' },
  { label: 'Colour or finish' },
  { label: 'Thickness (mm)', numeric: true },
  { label: 'Price per metre (₹)', numeric: true },
  { label: 'Actions', size: 'narrow', hideLabel: true },
];

export function EdgeBandsCard() {
  const { settings, update } = useSettings();
  const { edgeBands } = settings;
  const editor = useListEditor(edgeBands, (next) => update({ edgeBands: next }));

  return (
    <Card title="Edge band" aside={<SampleBadge />}>
      <DataTable caption="Edge band" columns={COLUMNS}>
        {edgeBands.map((b) => (
          <tr key={b.id}>
            <td><TextField label="Name" hideLabel required selectOnMount={b.id === editor.addedId} value={b.name} onChange={(name) => editor.change(b.id, { name })} /></td>
            <td><TextField label={`${b.name}: colour or finish`} hideLabel value={b.colour} onChange={(colour) => editor.change(b.id, { colour })} /></td>
            <td><NumberField label={`${b.name}: thickness in mm`} hideLabel {...BAND_THICKNESS} value={b.thickness} onChange={(thickness) => editor.change(b.id, { thickness })} /></td>
            <td><NumberField label={`${b.name}: price per metre in rupees`} hideLabel {...PRICE} value={b.pricePerMetre} onChange={(pricePerMetre) => editor.change(b.id, { pricePerMetre })} /></td>
            <td><DeleteButton name={b.name} keepReason={edgeBands.length === 1 && 'At least one edge band is needed'} onClick={() => editor.remove(b)} /></td>
          </tr>
        ))}
      </DataTable>
      <Button onClick={() => editor.add({ name: 'New edge band', colour: '', thickness: 800, pricePerMetre: 0 })}>
        Add edge band
      </Button>
    </Card>
  );
}
