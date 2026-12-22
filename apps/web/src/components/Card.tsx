import type { ReactNode } from 'react';
import './Card.css';

interface Props {
  title?: string;
  /** Next to the title, such as a button to change it. */
  titleAction?: ReactNode;
  description?: string;
  /** Shown at the right of the title, such as a badge or button. */
  aside?: ReactNode;
  children: ReactNode;
}

export function Card({ title, titleAction, description, aside, children }: Props) {
  return (
    <section className="card">
      {title && (
        <div className="card__header">
          <div>
            <div className="card__title"><h2>{title}</h2>{titleAction}</div>
            {description && <p className="card__description">{description}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}
