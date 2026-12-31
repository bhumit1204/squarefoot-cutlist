import { setupSteps } from '@squarefoot/core';
import { useEffect, useRef, useState } from 'react';
import { BUSINESS_PAGES, JOB_PAGES, pageLink, STEPS, useCanOpen, useTitleOf, type PageId } from '../routes';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { AccountDialog } from './AccountDialog';
import { Avatar } from './Avatar';
import { FindButton } from './FindButton';
import { LineIcon, type LineIconName } from './LineIcon';
import { Logo } from './Logo';
import './Sidebar.css';

const ICONS: Partial<Record<PageId, LineIconName>> = {
  home: 'home', work: 'board', customers: 'people', billing: 'bill', stock: 'box',
  reports: 'chart', company: 'building', settings: 'gear', guide: 'flag', 'style-guide': 'edit',
};
/** Seldom needed, so they stand last. */
const LAST: PageId[] = ['company', 'settings', 'style-guide'];

/** Navigation. A sidebar on desktop, a top bar on smaller screens. */
export function Sidebar({ current }: { current: PageId }) {
  const { user, isOwner } = useSession();
  const { order, customers } = useJob();
  // Only for a new business. It goes away when nothing is missing.
  const needsSetup = setupSteps(useSettings().settings).some((step) => step.missing.length > 0) && isOwner;
  const canOpen = useCanOpen();
  const titleOf = useTitleOf();
  const [showAccount, setShowAccount] = useState(false);

  // The top bar of a phone scrolls sideways, so what is chosen may be out of sight.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const chosen = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (chosen) nav.current!.scrollTo({ left: chosen.offsetLeft - nav.current!.offsetLeft - 24 });
  }, [current]);

  const link = (id: PageId, title = titleOf(id)) => (
    <li key={id}>
      <a className={`sidebar__link${id === current ? ' sidebar__link--active' : ''}`} href={pageLink(id)} aria-current={id === current ? 'page' : undefined}>
        {ICONS[id] && <LineIcon name={ICONS[id]} />}
        {title}
      </a>
    </li>
  );
  const pages = BUSINESS_PAGES.filter((page) => canOpen(page.id)).map((page) => page.id);
  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const isInJob = STEPS.some((step) => step.id === current);
  const customer = customers.find((c) => c.id === order.customerId)?.name;

  return (
    <header className="sidebar no-print">
      <div className="sidebar__brand">
        <Logo kind="name" />
        <Logo kind="mark" />
      </div>
      <FindButton />
      <nav className="sidebar__nav" ref={nav} aria-label="Main">
        <ul className="sidebar__list">
          {needsSetup && link('guide', 'Finish setup')}
          {pages.filter((id) => !LAST.includes(id)).map((id) => link(id))}
        </ul>
        {/* Its steps are at the top of the page */}
        {jobPage && (
          <a className={`sidebar__job${isInJob ? ' sidebar__job--active' : ''}`} href={pageLink(jobPage.id)} aria-current={isInJob ? 'true' : undefined} title={customer}>
            <LineIcon name="cabinet" />
            <span className="sidebar__job-text"><span className="visually-hidden">Open job </span><strong>{order.number}</strong><span className="sidebar__job-name">{customer ?? 'No customer yet'}</span></span>
          </a>
        )}
        <ul className="sidebar__list sidebar__list--last">{pages.filter((id) => LAST.includes(id)).map((id) => link(id))}</ul>
      </nav>
      <button type="button" className="sidebar__user" title="Password and log out" onClick={() => setShowAccount(true)}>
        <Avatar name={user.name} />
        <span className="sidebar__user-name">{user.name}<span className="sidebar__role">{isOwner ? 'Owner' : 'Staff'}</span></span>
      </button>
      {showAccount && <AccountDialog onClose={() => setShowAccount(false)} />}
    </header>
  );
}
