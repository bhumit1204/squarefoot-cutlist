import type { BaseRecord, Customer, Order, Paise, PricingMode, Product, QuotationAmounts, Settings } from './types';

/** What the server keeps for the whole business, next to jobs and settings. */

/** The owner sees everything. Staff don't see costs, and can't change Setup, company details or users. */
export type Role = 'owner' | 'staff';

export interface User extends BaseRecord {
  name: string;
  username: string;
  role: Role;
  /** False for someone who left. Their name stays on what they made. */
  active: boolean;
}

export interface JobSummary {
  id: string;
  number: string;
  customerName: string;
  products: number;
  updatedAt: string;
  updatedBy: string;
}

export type DocumentKind = 'quotation' | 'bill';

export interface DocumentSummary {
  id: string;
  kind: DocumentKind;
  number: string;
  /** 1 for the first. A changed quotation keeps its number and gets the next revision. Bills are always 1. */
  revision: number;
  /** Made before going live, so not a real invoice. */
  demo: boolean;
  /** In India, as '2026-12-23'. */
  date: string;
  jobId: string;
  jobNumber: string;
  customerName: string;
  customerPhone: string;
  total: Paise;
  createdBy: string;
  createdAt: string;
  /** Only bills can be cancelled. They stay in the list, so that no number is missing. */
  cancelled?: { at: string; by: string; reason: string };
}

/** The parts of a job that a document shows. */
export type DocumentOrder = Pick<Order, 'number' | 'products' | 'settingsSnapshot'>;
export type DocumentCustomer = Pick<Customer, 'name' | 'phone' | 'address' | 'stateCode' | 'gstin'>;

/** A quotation or bill exactly as it was made. Never changed afterwards. */
export interface SavedDocument extends DocumentSummary {
  pricing: PricingMode;
  /** Its settings have no rates, as staff can open it too. */
  order: DocumentOrder;
  customer: DocumentCustomer;
  amounts: QuotationAmounts;
  /** What the job cost to make. Only sent to the owner. */
  cost?: Paise;
}

/** A standard product that can be added to any job. */
export interface CatalogueItem extends BaseRecord {
  /** On its sticker. No two are the same. */
  code: string;
  /** Its `fixedPrice`, if any, is the price before GST. */
  product: Product;
}

/** Everything the app needs when it opens. */
export interface StartData {
  user: User;
  settings: Settings;
  settingsVersion: number;
  customers: Customer[];
  jobs: JobSummary[];
  catalogue: CatalogueItem[];
}
export interface SessionInfo {
  user: User | null;
  /** No owner has been made yet. */
  needsSetup: boolean;
  /** Only the computer that runs the server may make the first owner. */
  canSetUp: boolean;
}
