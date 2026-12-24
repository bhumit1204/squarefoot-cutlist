import { START_IDS, startSettings } from './startSettings';
import type { Settings } from './types';

const SAMPLE_DATE = '2026-01-01T00:00:00.000Z';

/** Fixed UUIDs, so sample products can refer to sample materials. */
const record = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  createdAt: SAMPLE_DATE,
  updatedAt: SAMPLE_DATE,
});

export const SAMPLE_IDS = START_IDS;

const SHEET = { sheetLength: 2440, sheetWidth: 1220 };

/** Made-up rates and a made-up company, for the tests. The app itself never uses them. */
export const sampleSettings: Settings = {
  ...startSettings,
  materials: [
    { ...record(1), name: '18mm BWP ply', colour: 'White', thickness: 18, ...SHEET, hasGrain: true, pricePerSheet: 3_200_00 },
    { ...record(2), name: '18mm MDF', colour: 'Plain', thickness: 18, ...SHEET, hasGrain: false, pricePerSheet: 1_900_00 },
    { ...record(3), name: '6mm back ply', colour: 'White', thickness: 6, ...SHEET, hasGrain: false, pricePerSheet: 1_100_00 },
    { ...record(4), name: '18mm laminated ply', colour: 'Walnut', thickness: 18, ...SHEET, hasGrain: true, pricePerSheet: 4_600_00 },
  ],
  laminates: [
    { ...record(31), name: '0.8mm sunmica', colour: 'White', thickness: 800, ...SHEET, hasGrain: false, pricePerSheet: 850_00 },
    { ...record(32), name: '1mm sunmica', colour: 'Natural oak', thickness: 1000, ...SHEET, hasGrain: true, pricePerSheet: 1_650_00 },
  ],
  edgeBands: [
    { ...record(11), name: '0.8mm edge band', colour: '', thickness: 800, pricePerMetre: 12_00 },
    { ...record(12), name: '2mm edge band', colour: '', thickness: 2000, pricePerMetre: 28_00 },
  ],
  hardware: [
    { ...record(21), name: 'Soft-close hinge', kind: 'hinge', pricedPer: 'piece', price: 120_00 },
    { ...record(22), name: 'Handle', kind: 'handle', pricedPer: 'piece', price: 180_00 },
    { ...record(23), name: 'Drawer channel (pair)', kind: 'channel', pricedPer: 'piece', price: 450_00 },
    { ...record(24), name: 'Hanging rod', kind: 'rod', pricedPer: 'metre', price: 250_00 },
    { ...record(25), name: 'Sliding door fitting (per door)', kind: 'sliding', pricedPer: 'piece', price: 1_800_00 },
  ],
  labour: { mode: 'perSqft', rate: 150_00 },
  margin: 2000,
  company: {
    ...startSettings.company,
    address: '1 Sample Road, Pune, Maharashtra',
    // The example in the GST portal's own documents
    gstin: '27AAPFU0939F1ZV',
    hsn: '9403',
  },
};
