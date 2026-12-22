import type { ReactNode } from 'react';
import './Card.css';

interface Props {
  title?: string;
  description?: string;
  /** Shown at the right of the title, such as a badge or button. */
  aside?: ReactNode;
  children: ReactNode;
}

export function Card({ title, description, aside, children }: Props) {
  return (
    <section className="card">
      {title && (
        <div className="card__header">
          <div>
            <h2>{title}</h2>
            {description && <p className="card__description">{description}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}
