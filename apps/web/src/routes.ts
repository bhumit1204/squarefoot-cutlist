import { useSyncExternalStore, type ComponentType } from 'react';
import { CutListPage } from './pages/CutListPage';
import { JobPage } from './pages/JobPage';
import { QuotationPage } from './pages/QuotationPage';
import { SettingsPage } from './pages/SettingsPage';
import { SheetLayoutPage } from './pages/SheetLayoutPage';
import { StyleGuidePage } from './pages/StyleGuidePage';
import { SmartCheckPage } from './smart/SmartCheckPage';

export type PageId = 'job' | 'cut-list' | 'sheets' | 'quotation' | 'smart' | 'settings' | 'style-guide';

interface Page {
  id: PageId;
  title: string;
  component: ComponentType;
}

/** For the owner, so apart from the steps of a job. */
export const SETUP_PAGE: Page = { id: 'settings', title: 'Setup (owner)', component: SettingsPage };

/** In the order the work is done. */
export const NAV_PAGES: Page[] = [
  { id: 'job', title: 'Job', component: JobPage },
  { id: 'cut-list', title: 'Cut list', component: CutListPage },
  { id: 'sheets', title: 'Sheet layout', component: SheetLayoutPage },
  { id: 'quotation', title: 'Quotation', component: QuotationPage },
  { id: 'smart', title: 'Smart check', component: SmartCheckPage },
];
if (import.meta.env.DEV) {
  NAV_PAGES.push({ id: 'style-guide', title: 'Style guide', component: StyleGuidePage });
}

/** The steps of a job, with the short names used in the step bar. */
export const STEPS: { id: PageId; label: string }[] = [
  { id: 'job', label: 'Job' },
  { id: 'cut-list', label: 'Cut list' },
  { id: 'sheets', label: 'Sheets' },
  { id: 'quotation', label: 'Quotation' },
];

/** undefined on the last step, and on pages that aren't part of a job. */
export function nextStep(current: PageId) {
  const index = STEPS.findIndex((step) => step.id === current);
  return index < 0 ? undefined : STEPS[index + 1];
}

export const pageLink = (id: PageId) => `#/${id}`;

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/**
 * The page named in the address, e.g. #/cut-list. Unknown addresses show the first page.
 * Hash addresses need no server, so they also work inside Electron.
 */
export function useCurrentPage(): Page {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return [...NAV_PAGES, SETUP_PAGE].find((page) => pageLink(page.id) === hash) ?? NAV_PAGES[0]!;
}
