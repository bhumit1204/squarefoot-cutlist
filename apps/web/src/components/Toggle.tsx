import { useId } from 'react';
import './Toggle.css';

interface Props<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** A choice between a few options, all of them visible. */
export function Toggle<T extends string>({ label, value, options, onChange }: Props<T>) {
  const name = useId();
  return (
    <fieldset className="toggle">
      <legend className="toggle__label">{label}</legend>
      <div className="toggle__options">
        {options.map((option) => (
          <label key={option.value} className="toggle__option">
            <input
              className="toggle__input visually-hidden" type="radio" name={name}
              checked={option.value === value} onChange={() => onChange(option.value)}
            />
            <span className="toggle__text">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
