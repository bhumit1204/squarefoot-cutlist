import { useEffect, useRef, useState, type ReactNode } from 'react';
import './InlineEdit.css';

/** Text that turns into a field when it is clicked. Enter, Escape or leaving the field turns it back. */
export function InlineEdit({ label, shown, children }: {
  /** What the button does, for example 'Change width'. */
  label: string;
  shown: ReactNode;
  /** The field. It should take the focus when it appears. */
  children: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!editing && returnFocus.current) button.current?.focus();
    returnFocus.current = false;
  }, [editing]);

  if (!editing) {
    return (
      <button ref={button} type="button" className="inline-edit" aria-label={label} title={label} onClick={() => setEditing(true)}>
        {shown}
      </button>
    );
  }
  return (
    <div
      className="inline-edit__field"
      onBlur={() => setEditing(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        returnFocus.current = true;
        setEditing(false);
      }}
    >
      {children}
    </div>
  );
}
