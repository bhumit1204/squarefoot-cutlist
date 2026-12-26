import type { Stage } from './work';

/**
 * Messages the app sends by itself over WhatsApp's own service (the Cloud API). Meta has to approve
 * these texts first, under exactly these names. What changes from message to message is {{1}}, {{2}} and so on.
 */
export interface Template {
  name: string;
  /** What it is for, for the owner. */
  use: string;
  /** With a PDF above the text */
  hasPdf: boolean;
  text: string;
  /** Meta asks for an example of each. */
  samples: string[];
}

export const TEMPLATES = {
  quotation: {
    name: 'sf_quotation', use: 'A quotation, when you press Send', hasPdf: true,
    text: 'Hello {{1}}, here is our quotation {{2}} for your furniture. The total is {{3}}, including GST. Please call us if you want a change, or if we can start.',
    samples: ['Meena Shah', 'QTN/26-27/0012', '₹1,48,000'],
  },
  bill: {
    name: 'sf_bill', use: 'A bill, when you press Send', hasPdf: true,
    text: 'Hello {{1}}, here is your bill {{2}} for {{3}}, including GST. Payment: {{4}}. Thank you for your order.',
    samples: ['Meena Shah', 'SFI/26-27/0012', '₹1,48,000', '₹98,000 is still to be paid'],
  },
  stage: {
    name: 'sf_job_update', use: 'How far a job is, to the customer', hasPdf: false,
    text: 'Hello {{1}}, here is an update on your order {{2}}: {{3}}. Please call us if you have a question.',
    samples: ['Meena Shah', 'J-0042', 'your furniture is being made now'],
  },
  stock: {
    name: 'sf_low_stock', use: 'Low stock, to you', hasPdf: false,
    text: 'Stock is low in the workshop: {{1}}. Please buy more in time.',
    samples: ['White plywood 18 mm, 3 sheets left'],
  },
} satisfies Record<string, Template>;
export type TemplateId = keyof typeof TEMPLATES;
/** Chosen in Meta when a text is entered: 'English' */
export const TEMPLATE_LANGUAGE = 'en';

/** What the customer reads at a stage. An enquiry, and an order that didn't come, are never told. A quotation is sent with its PDF instead. */
export const STAGE_UPDATES = {
  confirmed: 'your order is confirmed',
  making: 'your furniture is being made now',
  ready: 'your furniture is ready, and we will call you about the delivery',
  delivered: 'your furniture is delivered, thank you for choosing us',
} as const satisfies Partial<Record<Stage, string>>;
export type ToldStage = keyof typeof STAGE_UPDATES;
export const TOLD_STAGES = Object.keys(STAGE_UPDATES) as ToldStage[];
export const isToldStage = (stage: Stage): stage is ToldStage => stage in STAGE_UPDATES;

/** One line without gaps, as Meta refuses anything else. Never empty. */
export const cleanValue = (text: string, longest = 300) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return (line.length > longest ? `${line.slice(0, longest - 1)}…` : line) || '-';
};
export const fillTemplate = (id: TemplateId, values: readonly string[]) =>
  TEMPLATES[id].text.replace(/\{\{(\d+)\}\}/g, (_, n: string) => values[Number(n) - 1] ?? '');

const LISTED = 10;
/** 'White plywood 18 mm, 3 sheets left; ...' */
export function lowStockText(sheets: readonly { name: string; sheets: number }[]): string {
  const listed = sheets.slice(0, LISTED).map((s) => `${s.name}, ${s.sheets < 0 ? 'none' : s.sheets === 1 ? '1 sheet' : `${s.sheets} sheets`} left`);
  return [...listed, ...(sheets.length > LISTED ? [`and ${sheets.length - LISTED} more`] : [])].join('; ');
}
/** Only once the owner set a number for it. */
export const isLow = ({ sheets, warnBelow }: { sheets: number; warnBelow?: number }) => warnBelow !== undefined && sheets < warnBelow;

/** What the owner chose. Nothing is sent by itself until they switch it on. */
export interface MessageOptions {
  stages: ToldStage[];
  stockAlerts: boolean;
  /** Where alerts about stock go */
  ownerPhone: string;
}
export const NO_MESSAGES: MessageOptions = { stages: [], stockAlerts: false, ownerPhone: '' };

/** 'sent' is taken by WhatsApp. Whether it arrived is only known if Meta may tell the app. */
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'received';
export interface SentMessage {
  id: string;
  at: string;
  /** 'reply' came from a customer. */
  kind: TemplateId | 'test' | 'reply';
  name: string;
  phone: string;
  text: string;
  status: MessageStatus;
  /** Why it failed */
  error: string | null;
  jobNumber: string | null;
  by: string;
}
export interface MessagesInfo {
  /** The keys for WhatsApp are there. */
  on: boolean;
  /** For Meta to tell the app what arrived. null without the app secret. */
  verifyToken: string | null;
  options: MessageOptions;
  messages: SentMessage[];
  /** Taken by WhatsApp since the 1st of the month */
  thisMonth: number;
}
