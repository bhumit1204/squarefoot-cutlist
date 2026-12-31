import type { Right } from '@squarefoot/core';
import { useSyncExternalStore, type ComponentType } from 'react';
import { BillingPage } from './pages/BillingPage';
import { CompanyPage } from './pages/CompanyPage';
import { CustomersPage } from './pages/CustomersPage';
import { CutListPage } from './pages/CutListPage';
import { GuidePage } from './pages/GuidePage';
import { HomePage } from './pages/HomePage';
import { ImportPage } from './pages/ImportPage';
import { JobPage } from './pages/JobPage';
import { PurchasePage } from './pages/PurchasePage';
import { QuotationPage } from './pages/QuotationPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SheetLayoutPage } from './pages/SheetLayoutPage';
import { StickersPage } from './pages/StickersPage';
import { StockPage } from './pages/StockPage';
import { StyleGuidePage } from './pages/StyleGuidePage';
import { WorkPage } from './pages/WorkPage';
import { useSession } from './state/SessionContext';

export type PageId = 'home' | 'job' | 'cut-list' | 'sheets' | 'quotation' | 'work' | 'customers' | 'billing' | 'stock' | 'reports' | 'company' | 'settings' | 'stickers' | 'purchase' | 'import' | 'guide' | 'style-guide';

interface Page {
  id: PageId;
  title: string;
  component: ComponentType;
  /** Staff need one of these rights. Without any, it is only for the owner. */
  rights: Right[];
  /** For staff who only have a part of it. */
  staffTitle?: { without: Right | 'owner'; title: string };
}

/** Where everyone starts, except those who only look after the products. */
const HOME: Page = { id: 'home', title: 'Home', component: HomePage, rights: ['jobs', 'cutting', 'quotations', 'bills', 'payments', 'stock'] };
/** The steps of a job, in the order the work is done. */
export const JOB_PAGES: Page[] = [
  { id: 'job', title: 'Job', component: JobPage, rights: ['jobs'] },
  { id: 'cut-list', title: 'Cut list', component: CutListPage, rights: ['cutting'] },
  { id: 'sheets', title: 'Sheet layout', component: SheetLayoutPage, rights: ['cutting'] },
  { id: 'quotation', title: 'Quotation', staffTitle: { without: 'quotations', title: 'Make a bill' }, component: QuotationPage, rights: ['quotations', 'bills'] },
];
/** About the business as a whole. */
export const BUSINESS_PAGES: Page[] = [
  HOME,
  { id: 'work', title: 'Work', component: WorkPage, rights: ['jobs', 'cutting', 'quotations', 'bills'] },
  { id: 'customers', title: 'Customers', component: CustomersPage, rights: ['jobs', 'quotations', 'bills'] },
  { id: 'billing', title: 'Billing', component: BillingPage, rights: ['quotations', 'bills', 'cancelBills', 'payments'] },
  { id: 'stock', title: 'Stock', component: StockPage, rights: ['stock'] },
  { id: 'reports', title: 'Reports', component: ReportsPage, rights: [] },
  { id: 'company', title: 'My company', staffTitle: { without: 'owner', title: 'Products' }, component: CompanyPage, rights: ['products'] },
  { id: 'settings', title: 'Setup', component: SettingsPage, rights: [] },
];
if (import.meta.env.DEV) {
  BUSINESS_PAGES.push({ id: 'style-guide', title: 'Style guide', component: StyleGuidePage, rights: [] });
}
/** Opened with a button, so not in the menu. */
const OTHER_PAGES: Page[] = [
  { id: 'stickers', title: 'Stickers', component: StickersPage, rights: ['products'] },
  { id: 'purchase', title: 'Purchase list', component: PurchasePage, rights: ['cutting'] },
  { id: 'import', title: 'Import from Excel', component: ImportPage, rights: [] },
  { id: 'guide', title: 'Guided setup', component: GuidePage, rights: [] },
];

// Home first, as it is shown when the address names nothing else
const PAGES = [HOME, ...JOB_PAGES, ...BUSINESS_PAGES, ...OTHER_PAGES];

/** The steps of a job, with the short names used in the step bar. */
export const STEPS: { id: PageId; label: string }[] = [
  { id: 'job', label: 'Job' },
  { id: 'cut-list', label: 'Cut list' },
  { id: 'sheets', label: 'Sheets' },
  { id: 'quotation', label: 'Quotation' },
];

/** @param part of the page, such as the id of a bill */
export const pageLink = (id: PageId, part?: string) => `#/${id}${part ? `/${part}` : ''}`;
export const goTo = (id: PageId, part?: string) => void (window.location.hash = pageLink(id, part));

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const useAddress = () => useSyncExternalStore(subscribe, () => window.location.hash).slice(2).split('/');

/** Whether this user may open a page. */
export function useCanOpen(): (id: PageId) => boolean {
  const { isOwner, can } = useSession();
  return (id) => {
    const page = PAGES.find((p) => p.id === id);
    return isOwner || Boolean(page && can(...page.rights));
  };
}

/** What a page is called for this user. */
export function useTitleOf(): (id: PageId) => string {
  const { isOwner, can } = useSession();
  return (id) => {
    const { title, staffTitle } = PAGES.find((p) => p.id === id)!;
    if (isOwner || !staffTitle) return title;
    return staffTitle.without !== 'owner' && can(staffTitle.without) ? title : staffTitle.title;
  };
}

/** The page named in the address, e.g. #/cut-list. Any other address shows the first page this user may open. */
export function useCurrentPage(): Page {
  const [id] = useAddress();
  const canOpen = useCanOpen();
  const allowed = PAGES.filter((page) => canOpen(page.id));
  return allowed.find((page) => page.id === id) ?? allowed[0]!;
}

/** What comes after the page in the address: the 'products' of #/company/products. '' if nothing. */
export function usePagePart(): string {
  const [id, part] = useAddress();
  // The address can be of a page this user may not open, while another one is shown.
  return useCurrentPage().id === id ? (part ?? '') : '';
}
