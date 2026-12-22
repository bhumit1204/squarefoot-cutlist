import type { FieldProps } from './Field';
import { SelectField } from './SelectField';

interface Props extends FieldProps {
  value: string;
  records: { id: string; name: string; colour?: string }[];
  onChange: (id: string) => void;
}

/** Picks a record by name. Asks for a new choice if the chosen one no longer exists. */
export function RecordSelect({ value, records, ...rest }: Props) {
  const options = records.map(({ id, name, colour }) => ({
    value: id,
    label: colour ? `${name}, ${colour}` : name,
  }));
  const missing = !records.some((r) => r.id === value);
  if (missing) options.unshift({ value, label: 'Choose…' });
  return (
    <SelectField
      {...rest} value={value} options={options}
      error={missing ? 'The one used before is no longer in Settings.' : undefined}
    />
  );
}
