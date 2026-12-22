import type { Product, SizePresets } from '@squarefoot/core';
import { useState } from 'react';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { Field, type FieldProps } from '../../components/Field';
import { useSettings } from '../../state/SettingsContext';
import { PRODUCT_SIZE } from './limits';

const COLUMNS: Column[] = [
  { label: 'Product' },
  { label: 'Widths (mm)', size: 'wide' },
  { label: 'Heights (mm)', size: 'wide' },
  { label: 'Depths (mm)', size: 'wide' },
];
const PRODUCTS: { type: Product['type']; name: string }[] = [
  { type: 'wardrobe', name: 'Wardrobe' },
  { type: 'kitchenBase', name: 'Kitchen base' },
  { type: 'tvUnit', name: 'TV unit' },
];
const SIZES: (keyof SizePresets)[] = ['widths', 'heights', 'depths'];

export function SizePresetsCard() {
  const { settings, update } = useSettings();
  const { sizePresets } = settings;

  return (
    <Card title="Common sizes" description="Offered as buttons on the Job screen. Separate them with commas." aside={<SampleBadge />}>
      <DataTable caption="Common sizes of each product" columns={COLUMNS}>
        {PRODUCTS.map(({ type, name }) => (
          <tr key={type}>
            <th scope="row" className="data-table__row-heading">{name}</th>
            {SIZES.map((size) => (
              <td key={size}>
                <NumberListField
                  label={`${name}: ${size} in mm`} hideLabel value={sizePresets[type][size]}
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

/** Whole numbers with commas between them. Kept in order and without repeats. */
function NumberListField({ value, onChange, ...field }: FieldProps & { value: number[]; onChange: (value: number[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  const read = (input: string): number[] | null => {
    const numbers = input.split(/[,\s]+/).filter(Boolean).map(Number);
    const valid = numbers.every((n) => Number.isInteger(n) && n >= PRODUCT_SIZE.min && n <= PRODUCT_SIZE.max);
    return valid ? [...new Set(numbers)].sort((a, b) => a - b) : null;
  };
  const numbers = read(text);

  return (
    <Field {...field} error={numbers ? null : `Enter whole numbers from ${PRODUCT_SIZE.min} to ${PRODUCT_SIZE.max}.`}>
      {(control) => (
        <input
          {...control} type="text" inputMode="text" autoComplete="off" value={text}
          onChange={(event) => {
            setText(event.target.value);
            const next = read(event.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => numbers && setText(numbers.join(', '))}
        />
      )}
    </Field>
  );
}
