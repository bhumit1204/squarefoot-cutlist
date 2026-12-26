import { useState } from 'react';
import { Field, type FieldProps } from './Field';

interface Props extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  /** More than 1 gives a multi-line box. */
  rows?: number;
  /** Selects the text when the field first appears, for a row that was just added. */
  selectOnMount?: boolean;
  /** Turns what is typed into capital letters. */
  capitals?: boolean;
  /** What is wrong with the value, if anything. */
  error?: string | null | undefined;
}

/** If the text is required, passes it on only when it isn't blank. */
export function TextField({ value, onChange, required, rows = 1, selectOnMount, capitals, error: problem, ...field }: Props) {
  const [text, setText] = useState(value);
  const error = required && !text.trim() ? `This can’t be blank. Still using ${value}.` : problem ?? null;
  const change = (typed: string) => {
    const next = capitals ? typed.toUpperCase() : typed;
    setText(next);
    if (!required || next.trim()) onChange(next.trim());
  };

  return (
    <Field {...field} error={error}>
      {(control) =>
        rows > 1 ? (
          <textarea {...control} rows={rows} value={text} onChange={(e) => change(e.target.value)} />
        ) : (
          <input
            {...control}
            type="text"
            autoComplete="off"
            autoFocus={selectOnMount}
            onFocus={selectOnMount ? (e) => e.target.select() : undefined}
            value={text}
            onChange={(e) => change(e.target.value)}
          />
        )
      }
    </Field>
  );
}
