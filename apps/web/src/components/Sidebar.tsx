import { setupSteps } from '@squarefoot/core';
import { useState, type ReactNode } from 'react';
import { BUSINESS_PAGES, JOB_PAGES, pageLink, useCanOpen, useTitleOf, type PageId } from '../routes';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { AccountDialog } from './AccountDialog';
import { FindButton } from './FindButton';
import { LineIcon, type LineIconName } from './LineIcon';
import { Logo } from './Logo';
import './Sidebar.css';

const ICONS: Partial<Record<PageId, LineIconName>> = { work: 'board', customers: 'people', billing: 'bill', stock: 'box', reports: 'chart', company: 'building', settings: 'gear', guide: 'flag' };

/** Navigation. A sidebar on desktop, a top bar on smaller screens. */
export function Sidebar({ current }: { current: PageId }) {
  const { user, isOwner } = useSession();
  // Only for a new business. It goes away when nothing is missing.
  const needsSetup = setupSteps(useSettings().settings).some((step) => step.missing.length > 0) && isOwner;
  const canOpen = useCanOpen();
  const titleOf = useTitleOf();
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
        <Logo kind="name" />
        <Logo kind="mark" />
      </div>
      <nav className="sidebar__nav" aria-label="Main">
        <ul className="sidebar__list">
          {needsSetup && <li className="sidebar__first">{link('guide', 'Finish setup', <LineIcon name="flag" />)}</li>}
          {JOB_PAGES.filter((page) => canOpen(page.id)).map(({ id }) => <li key={id}>{link(id, titleOf(id))}</li>)}
          {BUSINESS_PAGES.filter((page) => canOpen(page.id)).map(({ id }, i) => (
            <li key={id} className={i === 0 ? 'sidebar__group' : undefined}>
              {link(id, titleOf(id), ICONS[id] && <LineIcon name={ICONS[id]} />)}
            </li>
          ))}
        </ul>
      </nav>
      <FindButton />
      <button type="button" className="sidebar__link sidebar__user" title="Password and log out" onClick={() => setShowAccount(true)}>
        <LineIcon name="person" />
        <span className="sidebar__user-name">{user.name}</span>
      </button>
      {showAccount && <AccountDialog onClose={() => setShowAccount(false)} />}
    </header>
  );
}
