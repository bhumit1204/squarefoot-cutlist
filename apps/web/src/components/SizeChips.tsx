import { useId, useState } from 'react';
import { Chip } from './Chip';
import { useUnits } from '../state/useUnits';
import { LengthField } from './NumberField';
import './SizeChips.css';

interface Props {
  /** Without the unit, for example 'Width'. */
  label: string;
  hint?: string | undefined;
  value: number;
  presets: number[];
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** Common sizes to tap. Custom, or a size that isn't one of them, shows a field to type in. */
export function SizeChips({ label, hint, value, presets, min, max, onChange }: Props) {
  const id = useId();
  const units = useUnits();
  const [custom, setCustom] = useState(false);
  const typing = custom || !presets.includes(value);

  return (
    <div className="size-chips" role="group" aria-labelledby={id}>
      <span className="size-chips__label" id={id}>{label} <span className="size-chips__unit">{units.label}</span></span>
      <div className="size-chips__row">
        {presets.map((size) => (
          <Chip
            key={size} selected={!typing && size === value}
            onClick={() => {
              setCustom(false);
              onChange(size);
            }}
          >
            {units.size(size)}
          </Chip>
        ))}
        <Chip selected={typing} onClick={() => setCustom(true)}>Custom</Chip>
        {typing && (
          // Stay open while typing, also when the size passes one of the presets
          <div className="size-chips__field" onFocus={() => setCustom(true)}>
            <LengthField label={label} hideLabel autoFocus={custom} min={min} max={max} value={value} onChange={onChange} />
          </div>
        )}
      </div>
      {hint && <p className="size-chips__hint">{hint}</p>}
    </div>
  );
}
