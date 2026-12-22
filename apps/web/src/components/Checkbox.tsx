import './Checkbox.css';

interface Props {
  label: string;
  /** For table cells, where the column heading is the visible label. */
  hideLabel?: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Checkbox({ label, hideLabel, checked, onChange }: Props) {
  return (
    <label className="checkbox">
      <input
        className="checkbox__input"
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={hideLabel ? 'visually-hidden' : undefined}>{label}</span>
    </label>
  );
}
