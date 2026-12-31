import { LineIcon } from './LineIcon';
import './SearchField.css';

/** Narrows a list while typing. @param hint what can be searched for, such as 'Name or phone' */
export function SearchField({ hint, value, onChange }: { hint: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="search-field">
      <span className="visually-hidden">Find</span>
      <LineIcon name="search" />
      <input className="search-field__input" type="search" autoComplete="off" placeholder={hint} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
