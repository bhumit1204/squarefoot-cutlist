import type { BaseRecord, Company, Customer, Order, Paise, PricingMode, Product, QuotationAmounts, Settings, StockOffcut } from './types';
import type { ToldStage } from './whatsapp';

/** What the server keeps for the whole business, next to jobs and settings. */

/** The owner sees everything. Staff do what they have rights for. They never see costs, Setup, company details or users. */
export type Role = 'owner' | 'staff';

/**
 * What the owner can let staff do: make and change jobs and customers, see and change cut lists
 * and sheets, make quotations, make bills, cancel bills,
 * record payments, look after the stock, and print stickers of products and jobs.
 */
export const RIGHTS = ['jobs', 'cutting', 'quotations', 'bills', 'cancelBills', 'payments', 'stock', 'products'] as const;
export type Right = (typeof RIGHTS)[number];

/** Whether someone has at least one of these rights. The owner has them all. */
export const can = (user: Pick<User, 'role' | 'rights'>, ...anyOf: Right[]) =>
  user.role === 'owner' || anyOf.some((right) => user.rights.includes(right));
/** Rights that need a job to work with. */
export const JOB_RIGHTS: Right[] = ['jobs', 'cutting', 'quotations', 'bills', 'products'];

export interface User extends BaseRecord {
  name: string;
  /** What they log in with. Staff get a user ID, such as SFI-4827. */
  username: string;
  role: Role;
  rights: Right[];
  /** False for someone who left. Their name stays on what they made. */
  active: boolean;
}

export interface JobSummary {
  id: string;
  number: string;
  customerId: string | null;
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
  /** Made while the app was still a demo, so not a real invoice. New ones never are. */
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
  /** Received for the job so far. Only on valid bills. */
  paid?: Paise;
}

export const PAYMENT_METHODS = ['cash', 'upi', 'bank', 'cheque'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** What is typed in for a payment. */
export interface PaymentInput {
  /** Made in the browser, so that sending it twice makes one payment. */
  id: string;
  jobId: string;
  /** 'returned' is money given back to the customer. */
  kind: 'received' | 'returned';
  amount: Paise;
  method: PaymentMethod;
  /** When the money changed hands, as '2026-12-23'. */
  date: string;
  /** Such as a cheque or UPI number. */
  note: string;
}

/** Belongs to a job, so an advance counts for its bill as soon as there is one. Never changed, only cancelled. */
export interface Payment extends PaymentInput {
  number: string;
  jobNumber: string;
  /** The job's bill at that time. null for an advance. */
  billNumber: string | null;
  customerName: string;
  customerPhone: string;
  createdBy: string;
  createdAt: string;
  cancelled?: { at: string; by: string; reason: string };
}
/** With what its receipt shows of the company, as it was then. */
export interface SavedPayment extends Payment {
  company: Company;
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
  /** Received before the bill was made. Shown on it. */
  advance?: Paise;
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
  /** Only if WhatsApp is connected, with the stages that customers hear about. */
  whatsApp?: { stages: ToldStage[] };
}
export interface SessionInfo {
  user: User | null;
  /** No owner has been made yet. */
  needsSetup: boolean;
  /** Only the computer that runs the server may make the first owner. */
  canSetUp: boolean;
}

/** How many whole sheets there are of a board or sunmica. Can be below 0 if not all bought sheets were entered. */
export interface SheetStock {
  materialId: string;
  name: string;
  sheets: number;
  /** It is low with fewer sheets than this. Left out if the owner set nothing. */
  warnBelow?: number;
}
/** A leftover in stock, with where it came from. */
export interface OffcutInStock extends StockOffcut {
  materialName: string;
  /** null if it was added by hand. */
  fromJob: string | null;
  createdAt: string;
}
export interface Stock {
  sheets: SheetStock[];
  offcuts: OffcutInStock[];
}

/** Why the number of sheets changed. 'notCut' takes back a 'cut'. */
export type StockMoveKind = 'bought' | 'counted' | 'cut' | 'notCut';
export interface StockMove {
  id: string;
  kind: StockMoveKind;
  name: string;
  /** The change: below 0 for sheets that left. */
  sheets: number;
  jobNumber: string | null;
  note: string;
  createdBy: string;
  createdAt: string;
}
export interface StockMoveInput {
  /** Made in the browser, so that sending it twice counts once. */
  id: string;
  materialId: string;
  kind: 'bought' | 'counted';
  /** How many were bought, or how many there are now. */
  sheets: number;
  note: string;
}

/** What was taken from stock when a job was marked as cut. */
export interface JobCut {
  at: string;
  by: string;
  /** Of the job, so that later changes can be noticed. */
  version: number;
  sheets: { materialId: string; name: string; sheets: number }[];
  offcutsUsed: number;
  offcutsKept: number;
}

/** Who did what, for the owner. */
export interface ActivityEntry {
  at: string;
  by: string;
  text: string;
}
