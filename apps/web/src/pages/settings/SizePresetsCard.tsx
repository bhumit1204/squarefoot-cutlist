import type { Product, SizePresets } from '@squarefoot/core';
import { useState } from 'react';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { Field, type FieldProps } from '../../components/Field';
import { useUnits } from '../../state/useUnits';
import { parseLength } from '../../units';
import { useSettings } from '../../state/SettingsContext';
import { PRODUCT_SIZE } from './limits';

const columns = (unit: string): Column[] => [
  { label: 'Product' },
  { label: `Widths (${unit})`, size: 'wide' },
  { label: `Heights (${unit})`, size: 'wide' },
  { label: `Depths (${unit})`, size: 'wide' },
];
const PRODUCTS: { type: Product['type']; name: string }[] = [
  { type: 'wardrobe', name: 'Wardrobe' },
  { type: 'kitchenBase', name: 'Kitchen base' },
  { type: 'tvUnit', name: 'TV unit' },
  { type: 'custom', name: 'Custom unit' },
];
const SIZES: (keyof SizePresets)[] = ['widths', 'heights', 'depths'];

export function SizePresetsCard() {
  const { settings, update } = useSettings();
  const { sizePresets } = settings;
  const { label: unit } = useUnits();

  return (
    <Card title="Common sizes" description="Offered as buttons on the Job screen. Separate them with commas." aside={<SampleBadge />}>
      <DataTable caption="Common sizes of each product" columns={columns(unit)}>
        {PRODUCTS.map(({ type, name }) => (
          <tr key={type}>
            <th scope="row" className="data-table__row-heading">{name}</th>
            {SIZES.map((size) => (
              <td key={size}>
                <SizeListField
                  key={unit}
                  label={`${name}: ${size} (${unit})`} hideLabel value={sizePresets[type][size]}
                  onChange={(value) => update({ sizePresets: { ...sizePresets, [type]: { ...sizePresets[type], [size]: value } } })}
                />
              </td>
            ))}
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}

/** Sizes with commas between them. Kept in order and without repeats. */
function SizeListField({ value, onChange, ...field }: FieldProps & { value: number[]; onChange: (value: number[]) => void }) {
  const { unit, size, withUnit } = useUnits();
  const show = (sizes: number[]) => sizes.map(size).join(', ');
  const [text, setText] = useState(show(value));
  const read = (input: string): number[] | null => {
    const sizes = input.split(',').filter((part) => part.trim()).map((part) => parseLength(part, unit));
    const isValid = (mm: number | null): mm is number => mm !== null && mm >= PRODUCT_SIZE.min && mm <= PRODUCT_SIZE.max;
    return sizes.every(isValid) ? [...new Set(sizes)].sort((a, b) => a - b) : null;
  };
  const numbers = read(text);

  return (
    <Field {...field} error={numbers ? null : `Enter sizes from ${size(PRODUCT_SIZE.min)} to ${withUnit(PRODUCT_SIZE.max)}, with commas.`}>
      {(control) => (
        <input
          {...control} type="text" inputMode="text" autoComplete="off" value={text}
          onChange={(event) => {
            setText(event.target.value);
            const next = read(event.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => numbers && setText(show(numbers))}
        />
      )}
    </Field>
  );
}
