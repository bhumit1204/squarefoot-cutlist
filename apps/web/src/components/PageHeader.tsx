import type { ReactNode } from 'react';
import './PageHeader.css';

interface Props {
  title: string;
  /** Next to the title, such as a button to change it. */
  titleAction?: ReactNode;
  description?: ReactNode;
  /** Buttons on the right. Left out of printouts. */
  actions?: ReactNode;
}

export function PageHeader({ title, titleAction, description, actions }: Props) {
  return (
    <div className="page-header">
      <div>
        <div className="page-header__title"><h1>{title}</h1>{titleAction && <div className="no-print">{titleAction}</div>}</div>
        {description && <p className="page-header__description">{description}</p>}
      </div>
      {actions && <div className="row no-print">{actions}</div>}
    </div>
  );
}
