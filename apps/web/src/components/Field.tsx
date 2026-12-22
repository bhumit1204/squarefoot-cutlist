import { useId, type ReactNode } from 'react';
import './Field.css';

/** What the input needs, so that its label, hint and error are read out with it. */
export interface ControlProps {
  id: string;
  className: string;
  'aria-describedby': string | undefined;
  'aria-invalid': boolean;
}

export interface FieldProps {
  label: string;
  /** For inputs in tables, where the column heading is the visible label. */
  hideLabel?: boolean;
  hint?: string;
}

interface Props extends FieldProps {
  error?: string | null;
  children: (control: ControlProps) => ReactNode;
}

/** Label, hint and error around any input. */
export function Field({ label, hideLabel, hint, error, children }: Props) {
  const id = useId();
  const message = error ?? hint;
  return (
    <div className="field">
      <label className={hideLabel ? 'visually-hidden' : 'field__label'} htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        className: `field__control${error ? ' field__control--invalid' : ''}`,
        'aria-describedby': message ? `${id}-message` : undefined,
        'aria-invalid': Boolean(error),
      })}
      {message && (
        <p id={`${id}-message`} className={error ? 'field__error' : 'field__hint'}>
          {message}
        </p>
      )}
    </div>
  );
}
