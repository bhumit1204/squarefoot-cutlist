import { useSyncExternalStore, type ComponentType } from 'react';
import { BillingPage } from './pages/BillingPage';
import { CompanyPage } from './pages/CompanyPage';
import { CutListPage } from './pages/CutListPage';
import { JobPage } from './pages/JobPage';
import { QuotationPage } from './pages/QuotationPage';
import { SettingsPage } from './pages/SettingsPage';
import { SheetLayoutPage } from './pages/SheetLayoutPage';
import { StickersPage } from './pages/StickersPage';
import { StyleGuidePage } from './pages/StyleGuidePage';

export type PageId = 'job' | 'cut-list' | 'sheets' | 'quotation' | 'billing' | 'company' | 'settings' | 'stickers' | 'style-guide';

interface Page {
  id: PageId;
  title: string;
  component: ComponentType;
  ownerOnly?: boolean;
}

/** The steps of a job, in the order the work is done. */
export const JOB_PAGES: Page[] = [
  { id: 'job', title: 'Job', component: JobPage },
  { id: 'cut-list', title: 'Cut list', component: CutListPage },
  { id: 'sheets', title: 'Sheet layout', component: SheetLayoutPage },
  { id: 'quotation', title: 'Quotation', component: QuotationPage },
];
/** About the business as a whole. */
export const BUSINESS_PAGES: Page[] = [
  { id: 'billing', title: 'Billing', component: BillingPage },
  { id: 'company', title: 'My company', component: CompanyPage },
  { id: 'settings', title: 'Setup', component: SettingsPage, ownerOnly: true },
];
if (import.meta.env.DEV) {
  BUSINESS_PAGES.push({ id: 'style-guide', title: 'Style guide', component: StyleGuidePage });
}
/** Opened with a button, so not in the menu. */
const OTHER_PAGES: Page[] = [{ id: 'stickers', title: 'Stickers', component: StickersPage }];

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

/** @param part of the page, such as the id of a bill */
export const pageLink = (id: PageId, part?: string) => `#/${id}${part ? `/${part}` : ''}`;
export const goTo = (id: PageId, part?: string) => void (window.location.hash = pageLink(id, part));

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const useAddress = () => useSyncExternalStore(subscribe, () => window.location.hash).slice(2).split('/');

/** The page named in the address, e.g. #/cut-list. Unknown addresses show the first page. */
export function useCurrentPage(isOwner: boolean): Page {
  const [id] = useAddress();
  return [...JOB_PAGES, ...BUSINESS_PAGES, ...OTHER_PAGES].find((page) => page.id === id && (isOwner || !page.ownerOnly)) ?? JOB_PAGES[0]!;
}

/** What comes after the page in the address: the 'products' of #/company/products. '' if nothing. */
export const usePagePart = () => useAddress()[1] ?? '';
