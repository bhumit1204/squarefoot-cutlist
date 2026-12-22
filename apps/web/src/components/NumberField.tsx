import { formatDecimal, parseDecimal } from '@squarefoot/core';
import { useState } from 'react';
import { Field, type FieldProps } from './Field';

interface Props extends FieldProps {
  /** Whole number of the stored unit, such as paise. */
  value: number;
  onChange: (value: number) => void;
  /** Decimal places between the stored and the shown unit: 2 for paise shown as rupees. */
  decimals?: number;
  /** Limits, in the stored unit. */
  min: number;
  max: number;
  autoFocus?: boolean;
}

/** Passes on a number only when it is valid. Until then the last good value stays in use. */
export function NumberField({ value, onChange, decimals = 0, min, max, autoFocus, ...field }: Props) {
  const show = (n: number) => formatDecimal(n, decimals);
  const [text, setText] = useState(() => show(value));
  const [lastValue, setLastValue] = useState(value);

  // The value was changed from outside this field, so show the new one.
  if (value !== lastValue) {
    setLastValue(value);
    setText(show(value));
  }

  const read = (input: string) => {
    const number = parseDecimal(input, decimals);
    return number !== null && number >= min && number <= max ? number : null;
  };

  let error: string | null = null;
  if (read(text) === null) {
    const kind = decimals === 0 ? 'whole number' : 'number';
    error = `Enter a ${kind} from ${show(min)} to ${show(max)}.`;
    if (value >= min && value <= max) error += ` Still using ${show(value)}.`;
  }

  return (
    <Field {...field} error={error}>
      {(control) => (
        <input
          {...control}
          className={`${control.className} field__control--number`}
          type="text"
          inputMode={decimals === 0 ? 'numeric' : 'decimal'}
          autoComplete="off"
          autoFocus={autoFocus}
          // Ready to type over
          onFocus={(event) => event.target.select()}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            const number = read(event.target.value);
            if (number !== null) {
              setLastValue(number);
              onChange(number);
            }
          }}
          onBlur={() => {
            const number = read(text);
            if (number !== null) setText(show(number));
          }}
        />
      )}
    </Field>
  );
}
