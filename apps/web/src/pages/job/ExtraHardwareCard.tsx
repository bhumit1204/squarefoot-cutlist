import type { HardwareItem, HardwareUse } from '@squarefoot/core';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { DeleteButton } from '../../components/DeleteButton';
import { LengthField, NumberField } from '../../components/NumberField';
import { RecordSelect } from '../../components/RecordSelect';
import { useUnits } from '../../state/useUnits';
import { useJob } from '../../state/JobContext';

const columns = (unit: string): Column[] => [
  { label: 'Item', size: 'wide' },
  { label: 'Quantity', numeric: true },
  { label: `Length of each (${unit})`, numeric: true },
  { label: 'Actions', size: 'narrow', hideLabel: true },
];

/** Only items priced per metre have a length. */
const lengthFor = (item: HardwareItem, length = 1000) =>
  item.pricedPer === 'metre' ? { length } : {};

export function ExtraHardwareCard() {
  const { order, updateOrder } = useJob();
  const { label: unit } = useUnits();
  const { hardware } = order.settingsSnapshot;
  const uses = order.extraHardware;
  const itemOf = (id: string) => hardware.find((h) => h.id === id);

  const save = (extraHardware: HardwareUse[]) => updateOrder({ extraHardware });
  const replace = (index: number, use: HardwareUse) => save(uses.map((u, i) => (i === index ? use : u)));
  const add = () => {
    // Channels first, as no product adds them by itself.
    const item = hardware.find((h) => h.kind === 'channel') ?? hardware[0]!;
    save([...uses, { hardwareId: item.id, quantity: 1, ...lengthFor(item) }]);
  };

  return (
    <Card title="Extra hardware" description="Anything the products don’t already include, such as a lock or a light.">
      {uses.length > 0 && (
        <DataTable caption="Extra hardware" columns={columns(unit)}>
          {uses.map((use, i) => {
            const name = itemOf(use.hardwareId)?.name ?? 'Deleted item';
            return (
              // Rows have no id. Including the count redraws all rows when one is added or deleted.
              <tr key={`${uses.length}-${i}`}>
                <td>
                  <RecordSelect
                    label={`Extra item ${i + 1}`} hideLabel records={hardware} value={use.hardwareId}
                    onChange={(hardwareId) => replace(i, {
                      hardwareId, quantity: use.quantity, ...lengthFor(itemOf(hardwareId)!, use.length),
                    })}
                  />
                </td>
                <td><NumberField label={`${name}: quantity`} hideLabel min={1} max={10_000} value={use.quantity} onChange={(quantity) => replace(i, { ...use, quantity })} /></td>
                <td>{use.length !== undefined && <LengthField label={`${name}: length of each`} hideLabel min={1} max={10_000} value={use.length} onChange={(length) => replace(i, { ...use, length })} />}</td>
                <td><DeleteButton name={`extra item ${i + 1}, ${name}`} onClick={() => save(uses.filter((_, n) => n !== i))} /></td>
              </tr>
            );
          })}
        </DataTable>
      )}
      <Button onClick={add}>Add hardware</Button>
    </Card>
  );
}
