import type { ReactNode } from 'react';
import './EmptyState.css';

/** Fills a page or card that has nothing to show yet. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      <p className="empty-state__text">{children}</p>
    </div>
  );
}
