import {
  SAMPLE_NOTE, sampleCustomers, sampleOrder, sampleSettings, type Customer, type Order, type PricingMode, type Settings,
} from '@squarefoot/core';

/** Raise the number if saved data can no longer be read by the app. */
const SETTINGS_KEY = 'squarefoot.settings.v1';
const JOB_KEY = 'squarefoot.job.v1';

export interface JobData {
  customers: Customer[];
  order: Order;
  pricing: PricingMode;
  documentKind: DocumentKind;
}
export type DocumentKind = 'quotation' | 'bill';

/** null if nothing is saved, or what is saved can't be read. */
function read<T>(key: string): Partial<T> | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<T> | null;
  } catch {
    return null;
  }
}

/** Returns false if the browser won't save, for example because storage is full or blocked. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** The samples fill in any setting that was added to the app after the data was saved. */
function fillSettings(saved: Partial<Settings> | null | undefined): Settings {
  if (!saved || !Array.isArray(saved.materials)) return sampleSettings;
  const company = { ...sampleSettings.company, ...saved.company };
  // Earlier versions had this note in place of a demo address and GSTIN.
  if (company.address === SAMPLE_NOTE) company.address = sampleSettings.company.address;
  if (company.gstin === SAMPLE_NOTE) company.gstin = sampleSettings.company.gstin;
  return {
    ...sampleSettings,
    ...saved,
    rules: { ...sampleSettings.rules, ...saved.rules },
    company,
  };
}

/** Saved settings, or the samples if nothing usable is saved. */
export const loadSettings = (): Settings => fillSettings(read<Settings>(SETTINGS_KEY));
export const saveSettings = (settings: Settings): boolean => write(SETTINGS_KEY, settings);

/** The saved customers and job, or the samples if nothing usable is saved. */
export function loadJob(): JobData {
  const saved = read<JobData>(JOB_KEY);
  const order = saved?.order;
  if (
    !saved || !order || !Array.isArray(saved.customers) || !Array.isArray(order.products) ||
    !Array.isArray(order.panels) || !Array.isArray(order.extraHardware)
  ) {
    return { customers: sampleCustomers, order: sampleOrder, pricing: 'cost', documentKind: 'quotation' };
  }
  return {
    customers: saved.customers,
    // Not in jobs saved before the quotation screen existed.
    pricing: saved.pricing ?? 'cost',
    documentKind: saved.documentKind ?? 'quotation',
    order: {
      ...order,
      // Not in jobs saved before the cut list screen existed.
      sizeAdjustments: order.sizeAdjustments ?? [],
      settingsSnapshot: fillSettings(order.settingsSnapshot),
    },
  };
}
export const saveJob = (job: JobData): boolean => write(JOB_KEY, job);
