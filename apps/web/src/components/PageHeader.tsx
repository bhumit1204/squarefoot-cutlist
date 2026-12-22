import type { ReactNode } from 'react';
import './PageHeader.css';

interface Props {
  title: string;
  description?: string;
  /** Buttons on the right. Left out of printouts. */
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: Props) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p className="page-header__description">{description}</p>}
      </div>
      {actions && <div className="row no-print">{actions}</div>}
    </div>
  );
}
