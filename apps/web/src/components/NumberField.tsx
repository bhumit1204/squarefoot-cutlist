import { formatDecimal, parseDecimal } from '@squarefoot/core';
import { useState } from 'react';
import { useUnits } from '../state/useUnits';
import { parseLength } from '@squarefoot/core';
import { Field, type FieldProps } from './Field';

interface ValueProps extends FieldProps {
  /** Whole number of the stored unit, such as paise. */
  value: number;
  onChange: (value: number) => void;
  /** Limits, in the stored unit. */
  min: number;
  max: number;
  autoFocus?: boolean;
}

interface Format {
  show: (value: number) => string;
  /** null if the text isn't a valid value. */
  parse: (text: string) => number | null;
  /** For the error message: 'a whole number'. */
  kind: string;
  inputMode: 'numeric' | 'decimal' | 'text';
}

/** @param decimals places between the stored and the shown unit: 2 for paise shown as rupees */
export function NumberField({ decimals = 0, ...rest }: ValueProps & { decimals?: number }) {
  return (
    <ValueField
      {...rest} show={(n) => formatDecimal(n, decimals)} parse={(text) => parseDecimal(text, decimals)}
      kind={decimals === 0 ? 'a whole number' : 'a number'} inputMode={decimals === 0 ? 'numeric' : 'decimal'}
    />
  );
}

const EXAMPLES = { mm: 'a whole number', cm: 'a number', inch: 'inches, such as 47.25 or 47 1/4,', feet: `a size such as 4' 6"` };

/** A size in mm, typed and shown in the unit chosen in Setup. The unit is added to the label. */
export function LengthField({ label, ...rest }: ValueProps) {
  const { unit, label: unitLabel, size } = useUnits();
  return (
    <ValueField
      key={unit} {...rest} label={`${label} (${unitLabel})`} show={size} parse={(text) => parseLength(text, unit)}
      kind={EXAMPLES[unit]} inputMode={({ mm: 'numeric', cm: 'decimal', inch: 'text', feet: 'text' } as const)[unit]}
    />
  );
}

/** Passes on a value only when it is valid. Until then the last good one stays in use. */
function ValueField({ value, onChange, min, max, autoFocus, show, parse, kind, inputMode, ...field }: ValueProps & Format) {
  const [text, setText] = useState(() => show(value));
  const [lastValue, setLastValue] = useState(value);

  // The value was changed from outside this field, so show the new one.
  if (value !== lastValue) {
    setLastValue(value);
    setText(show(value));
  }

  const read = (input: string) => {
    const number = parse(input);
    return number !== null && number >= min && number <= max ? number : null;
  };

  let error: string | null = null;
  if (read(text) === null) {
    error = `Enter ${kind} from ${show(min)} to ${show(max)}.`;
    if (value >= min && value <= max) error += ` Still using ${show(value)}.`;
  }

  return (
    <Field {...field} error={error}>
      {(control) => (
        <input
          {...control}
          className={`${control.className} field__control--number`}
          type="text"
          inputMode={inputMode}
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
