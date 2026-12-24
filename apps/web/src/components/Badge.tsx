import type { ReactNode } from 'react';
import './Badge.css';

interface Props {
  tone?: 'neutral' | 'success' | 'warning' | 'error';
  children: ReactNode;
}

export function Badge({ tone = 'neutral', children }: Props) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}
