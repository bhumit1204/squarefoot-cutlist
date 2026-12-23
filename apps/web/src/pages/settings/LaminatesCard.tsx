import { SampleBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Checkbox } from '../../components/Checkbox';
import { DataTable, type Column } from '../../components/DataTable';
import { DeleteButton } from '../../components/DeleteButton';
import { LengthField, NumberField } from '../../components/NumberField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';
import { useUnits } from '../../state/useUnits';
import { BAND_THICKNESS, PRICE, SHEET_SIZE } from './limits';
import { useListEditor } from './useListEditor';

const columns = (unit: string): Column[] => [
  { label: 'Name', size: 'wide' },
  { label: 'Colour' },
  { label: 'Thickness (mm)', size: 'narrow', numeric: true },
  { label: `Length (${unit})`, size: 'narrow', numeric: true },
  { label: `Width (${unit})`, size: 'narrow', numeric: true },
  { label: 'Price per sheet (₹)', size: 'narrow', numeric: true },
  { label: 'Pattern' },
  { label: 'Actions', hideLabel: true },
];

export function LaminatesCard() {
  const { settings, update } = useSettings();
  const { laminates } = settings;
  const { label: unit } = useUnits();
  const editor = useListEditor(laminates, (next) => update({ laminates: next }));

  return (
    <Card
      title="Sunmica (laminates)" aside={<SampleBadge />}
      description="Tick Pattern if it has a direction. It runs along the sheet length, and pieces are then not turned."
    >
      <DataTable caption="Sunmica" columns={columns(unit)}>
        {laminates.map((l) => (
          <tr key={l.id}>
            <td><TextField label="Name" hideLabel required selectOnMount={l.id === editor.addedId} value={l.name} onChange={(name) => editor.change(l.id, { name })} /></td>
            <td><TextField label={`${l.name}: colour`} hideLabel value={l.colour} onChange={(colour) => editor.change(l.id, { colour })} /></td>
            <td><NumberField label={`${l.name}: thickness in mm`} hideLabel {...BAND_THICKNESS} value={l.thickness} onChange={(thickness) => editor.change(l.id, { thickness })} /></td>
            <td><LengthField label={`${l.name}: sheet length`} hideLabel {...SHEET_SIZE} value={l.sheetLength} onChange={(sheetLength) => editor.change(l.id, { sheetLength })} /></td>
            <td><LengthField label={`${l.name}: sheet width`} hideLabel {...SHEET_SIZE} value={l.sheetWidth} onChange={(sheetWidth) => editor.change(l.id, { sheetWidth })} /></td>
            <td><NumberField label={`${l.name}: price per sheet in rupees`} hideLabel {...PRICE} value={l.pricePerSheet} onChange={(pricePerSheet) => editor.change(l.id, { pricePerSheet })} /></td>
            <td><Checkbox label={`${l.name}: has a pattern with a direction`} hideLabel checked={l.hasGrain} onChange={(hasGrain) => editor.change(l.id, { hasGrain })} /></td>
            <td><DeleteButton name={l.name} onClick={() => editor.remove(l)} /></td>
          </tr>
        ))}
      </DataTable>
      <Button
        onClick={() => editor.add({
          name: 'New sunmica', colour: '', thickness: 1000, sheetLength: 2440, sheetWidth: 1220, hasGrain: false, pricePerSheet: 0,
        })}
      >
        Add sunmica
      </Button>
    </Card>
  );
}
