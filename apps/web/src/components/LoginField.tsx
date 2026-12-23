import { Field, type FieldProps } from './Field';

interface Props extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Tells password managers what to fill in or save. */
  kind: 'username' | 'current-password' | 'new-password';
  autoFocus?: boolean;
}

/** A login name or password. The text is passed on exactly as it is typed. */
export function LoginField({ value, onChange, kind, autoFocus, ...field }: Props) {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control} type={kind === 'username' ? 'text' : 'password'} autoComplete={kind} autoCapitalize="none" spellCheck={false}
          autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}
