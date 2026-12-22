import type { ReactNode } from 'react';
import { NAV_PAGES, pageLink, SETUP_PAGE, type PageId } from '../routes';
import { LineIcon } from './LineIcon';
import { Logo } from './Logo';
import './Sidebar.css';

/** Navigation. A sidebar on desktop, a top bar on smaller screens. */
export function Sidebar({ current }: { current: PageId }) {
  const link = ({ id, title }: { id: PageId; title: string }, icon?: ReactNode) => (
    <a
      className={`sidebar__link${id === current ? ' sidebar__link--active' : ''}`}
      href={pageLink(id)}
      aria-current={id === current ? 'page' : undefined}
    >
      {icon}
      {title}
    </a>
  );
  return (
    <header className="sidebar no-print">
      <div className="sidebar__brand">
        <Logo />
      </div>
      <nav className="sidebar__nav" aria-label="Main">
        <ul className="sidebar__list">
          {NAV_PAGES.map((page) => <li key={page.id}>{link(page)}</li>)}
          <li className="sidebar__setup">{link(SETUP_PAGE, <LineIcon name="gear" />)}</li>
        </ul>
      </nav>
      <p className="sidebar__note">Demo with sample data and rates</p>
    </header>
  );
}
