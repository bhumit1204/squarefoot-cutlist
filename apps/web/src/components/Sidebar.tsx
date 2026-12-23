import { useState, type ReactNode } from 'react';
import { BUSINESS_PAGES, JOB_PAGES, pageLink, type PageId } from '../routes';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { AccountDialog } from './AccountDialog';
import { LineIcon, type LineIconName } from './LineIcon';
import { Logo } from './Logo';
import './Sidebar.css';

const ICONS: Partial<Record<PageId, LineIconName>> = { billing: 'bill', company: 'building', settings: 'gear' };

/** Navigation. A sidebar on desktop, a top bar on smaller screens. */
export function Sidebar({ current }: { current: PageId }) {
  const { user, isOwner } = useSession();
  const { company } = useSettings().settings;
  const [showAccount, setShowAccount] = useState(false);

  const link = (id: PageId, title: string, icon?: ReactNode) => (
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
          {JOB_PAGES.map(({ id, title }) => <li key={id}>{link(id, title)}</li>)}
          {BUSINESS_PAGES.filter((page) => isOwner || !page.ownerOnly).map(({ id, title }, i) => (
            <li key={id} className={i === 0 ? 'sidebar__group' : undefined}>
              {link(id, title, ICONS[id] && <LineIcon name={ICONS[id]} />)}
            </li>
          ))}
        </ul>
      </nav>
      {company.demo && <p className="sidebar__note">Demo with sample data and rates</p>}
      <button type="button" className="sidebar__link sidebar__user" title="Password and log out" onClick={() => setShowAccount(true)}>
        <LineIcon name="person" />
        <span className="sidebar__user-name">{user.name}</span>
      </button>
      {showAccount && <AccountDialog onClose={() => setShowAccount(false)} />}
    </header>
  );
}
