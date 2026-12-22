import type { ReactNode } from 'react';
import './Notice.css';

interface Props {
  tone: 'success' | 'warning' | 'error';
  /** A button that puts it right. */
  action?: ReactNode;
  children: ReactNode;
}

/** A message across the page about something the user should act on. */
export function Notice({ tone, action, children }: Props) {
  return (
    <div className={`notice notice--${tone} no-print`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="notice__text">{children}</div>
      {action}
    </div>
  );
}

export function SaveWarning({ saved }: { saved: boolean }) {
  if (saved) return null;
  return (
    <Notice tone="error">
      This browser isn’t saving changes. They will be lost when you close the page.
    </Notice>
  );
}
