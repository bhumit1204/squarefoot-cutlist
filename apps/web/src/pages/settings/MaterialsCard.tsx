import { SampleBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Checkbox } from '../../components/Checkbox';
import { DataTable, type Column } from '../../components/DataTable';
import { NumberField } from '../../components/NumberField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';
import { DeleteButton } from '../../components/DeleteButton';
import { PRICE, SHEET_SIZE, SHEET_THICKNESS } from './limits';
import { useListEditor } from './useListEditor';

const COLUMNS: Column[] = [
  { label: 'Name', size: 'wide' },
  { label: 'Colour' },
  { label: 'Thickness (mm)', size: 'narrow', numeric: true },
  { label: 'Length (mm)', size: 'narrow', numeric: true },
  { label: 'Width (mm)', size: 'narrow', numeric: true },
  { label: 'Price per sheet (₹)', size: 'narrow', numeric: true },
  { label: 'Grain' },
  { label: 'Actions', hideLabel: true },
];

export function MaterialsCard() {
  const { settings, update } = useSettings();
  const { materials } = settings;
  const editor = useListEditor(materials, (next) => update({ materials: next }));

  return (
    <Card
      title="Sheet materials"
      description="Grain, if any, runs along the sheet length."
      aside={<SampleBadge />}
    >
      <DataTable caption="Sheet materials" columns={COLUMNS}>
        {materials.map((m) => (
          <tr key={m.id}>
            <td><TextField label="Name" hideLabel required selectOnMount={m.id === editor.addedId} value={m.name} onChange={(name) => editor.change(m.id, { name })} /></td>
            <td><TextField label={`${m.name}: colour`} hideLabel value={m.colour} onChange={(colour) => editor.change(m.id, { colour })} /></td>
            <td><NumberField label={`${m.name}: thickness in mm`} hideLabel {...SHEET_THICKNESS} value={m.thickness} onChange={(thickness) => editor.change(m.id, { thickness })} /></td>
            <td><NumberField label={`${m.name}: sheet length in mm`} hideLabel {...SHEET_SIZE} value={m.sheetLength} onChange={(sheetLength) => editor.change(m.id, { sheetLength })} /></td>
            <td><NumberField label={`${m.name}: sheet width in mm`} hideLabel {...SHEET_SIZE} value={m.sheetWidth} onChange={(sheetWidth) => editor.change(m.id, { sheetWidth })} /></td>
            <td><NumberField label={`${m.name}: price per sheet in rupees`} hideLabel {...PRICE} value={m.pricePerSheet} onChange={(pricePerSheet) => editor.change(m.id, { pricePerSheet })} /></td>
            <td><Checkbox label={`${m.name}: has grain`} hideLabel checked={m.hasGrain} onChange={(hasGrain) => editor.change(m.id, { hasGrain })} /></td>
            <td><DeleteButton name={m.name} keepReason={materials.length === 1 && 'At least one material is needed'} onClick={() => editor.remove(m)} /></td>
          </tr>
        ))}
      </DataTable>
      <Button
        onClick={() => editor.add({
          name: 'New material', colour: '', thickness: 18, sheetLength: 2440, sheetWidth: 1220,
          hasGrain: false, pricePerSheet: 0,
        })}
      >
        Add material
      </Button>
    </Card>
  );
}
