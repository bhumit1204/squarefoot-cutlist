import type { Settings } from './types';

/** Show this next to every demo value. */
export const SAMPLE_NOTE = 'Sample — replace with your values';

const SAMPLE_DATE = '2026-01-01T00:00:00.000Z';

/** Fixed UUIDs, so sample products can refer to sample materials. */
const record = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  createdAt: SAMPLE_DATE,
  updatedAt: SAMPLE_DATE,
});

export const SAMPLE_IDS = {
  ply18: record(1).id,
  mdf18: record(2).id,
  backPly6: record(3).id,
  laminatePly18: record(4).id,
  band08: record(11).id,
  band2: record(12).id,
  hinge: record(21).id,
  handle: record(22).id,
  channel: record(23).id,
  rod: record(24).id,
  sliding: record(25).id,
  whiteLaminate: record(31).id,
  oakLaminate: record(32).id,
} as const;

const SHEET = { sheetLength: 2440, sheetWidth: 1220 };

/** Every rate, rule and tax value here is a sample — replace with your values. */
export const sampleSettings: Settings = {
  ...record(100),
  units: 'mm',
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
  rules: {
    kerf: 4,
    edgeTrim: 10,
    doorGap: 3,
    backMethod: 'groove',
    grooveDepth: 8,
    grooveSetback: 18,
    backClearance: 2,
    shelfClearance: 1,
    shelfSetback: 20,
    plinthHeight: 75,
    railWidth: 100,
    deductEdgeBand: true,
    shelvesCanTurn: true,
    minOffcutLength: 300,
    minOffcutWidth: 300,
    hingeSteps: [
      { upTo: 900, count: 2 },
      { upTo: 1600, count: 3 },
      { upTo: 2100, count: 4 },
    ],
    hingesAboveLastStep: 5,
    allowForLaminate: true,
    laminateAllowance: 5,
    drawerSideGap: 13,
    drawerHeightGap: 40,
    drawerRearGap: 10,
    drawerDepthStep: 50,
    drawerGrooveDepth: 6,
    slidingOverlap: 30,
    slidingHeightGap: 40,
    slidingDepth: 80,
  },
  labour: { mode: 'perSqft', rate: 150_00 },
  margin: 2000,
  gst: 1800,
  sizePresets: {
    wardrobe: { widths: [900, 1200, 1500, 1800], heights: [2100, 2400], depths: [600] },
    kitchenBase: { widths: [450, 600, 800, 900], heights: [720], depths: [580] },
    tvUnit: { widths: [1200, 1500, 1800, 2100], heights: [450, 600], depths: [400] },
    custom: { widths: [600, 900, 1200, 1800], heights: [720, 1200, 2100], depths: [400, 580] },
  },
  company: {
    name: 'SquareFoot Innovations',
    // Marked as demo values because they are printed on every document.
    address: 'Demo address, Pune, Maharashtra',
    gstin: 'Demo (not registered)',
    stateCode: '27', // Maharashtra
    phone: '', email: '', bankName: '', accountName: '', accountNumber: '', ifsc: '', upiId: '',
    terms: '', hsn: '',
    quotationPrefix: 'QTN',
    billPrefix: 'SFI',
    billStart: { year: '', number: 1 },
    demo: true,
  },
};
