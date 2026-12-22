import { SAMPLE_NOTE } from '@squarefoot/core';
import type { ReactNode } from 'react';
import './Badge.css';

interface Props {
  tone?: 'neutral' | 'success' | 'warning' | 'error';
  children: ReactNode;
}

export function Badge({ tone = 'neutral', children }: Props) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

/** Put this next to every demo rate, rule or tax value. */
export function SampleBadge() {
  return <Badge tone="warning">{SAMPLE_NOTE}</Badge>;
}
