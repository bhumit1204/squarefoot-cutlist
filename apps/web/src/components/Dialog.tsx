import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import './Dialog.css';

interface Props {
  title: string;
  description?: string;
  /** Buttons along the bottom. */
  actions: ReactNode;
  onClose: () => void;
  /** Room for two columns. */
  wide?: boolean;
  children: ReactNode;
}

/** Shown for as long as it is rendered. The browser keeps the focus inside, and Escape closes it. */
export function Dialog({ title, description, actions, onClose, wide, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect closes the dialog before it leaves the page. Only then does the browser
  // put the focus back on the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref} className={`dialog${wide ? ' dialog--wide' : ''}`} aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {description && <p className="dialog__description">{description}</p>}
      <div className="dialog__body stack">{children}</div>
      <div className="dialog__actions">{actions}</div>
    </dialog>
  );
}
