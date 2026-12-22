import { NAV_PAGES, pageLink, type PageId } from '../routes';
import { Logo } from './Logo';
import './Sidebar.css';

/** Navigation. A sidebar on desktop, a top bar on smaller screens. */
export function Sidebar({ current }: { current: PageId }) {
  return (
    <header className="sidebar no-print">
      <div className="sidebar__brand">
        <Logo />
      </div>
      <nav className="sidebar__nav" aria-label="Main">
        <ul className="sidebar__list">
          {NAV_PAGES.map(({ id, title }) => (
            <li key={id}>
              <a
                className={`sidebar__link${id === current ? ' sidebar__link--active' : ''}`}
                href={pageLink(id)}
                aria-current={id === current ? 'page' : undefined}
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <p className="sidebar__note">Demo with sample data and rates</p>
    </header>
  );
}
