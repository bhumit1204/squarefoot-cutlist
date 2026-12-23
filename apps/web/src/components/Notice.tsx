import type { ReactNode } from 'react';
import './Notice.css';

interface Props {
  tone: 'warning' | 'error';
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
