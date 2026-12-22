import { useId } from 'react';
import { NumberField } from './NumberField';
import './Stepper.css';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Lets large numbers be typed as well. */
  typed?: boolean;
}

/** − 1 + */
export function Stepper({ label, value, min, max, onChange, typed }: Props) {
  const id = useId();
  return (
    <div className="stepper" role="group" aria-labelledby={id}>
      <span id={id} className="stepper__label">{label}</span>
      <div className="stepper__controls">
        <button type="button" className="stepper__button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        {typed
          ? <NumberField label={label} hideLabel min={min} max={max} value={value} onChange={onChange} />
          : <output className="stepper__value" aria-label={label}>{value}</output>}
        <button type="button" className="stepper__button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}
