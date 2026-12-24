import type { Settings } from './types';

const START_DATE = '2026-01-01T00:00:00.000Z';

/** Fixed UUIDs, so that code can refer to them. */
const record = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  createdAt: START_DATE,
  updatedAt: START_DATE,
});

export const START_IDS = {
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

/**
 * What a new business starts with: common sheets, fittings and cutting rules, but no prices. The
 * owner enters those, and nothing is quoted before that. See `unpricedItems`.
 */
export const startSettings: Settings = {
  ...record(100),
  units: 'mm',
  materials: [
    { ...record(1), name: '18mm BWP ply', colour: '', thickness: 18, ...SHEET, hasGrain: true, pricePerSheet: 0 },
    { ...record(3), name: '6mm back ply', colour: '', thickness: 6, ...SHEET, hasGrain: false, pricePerSheet: 0 },
    { ...record(4), name: '18mm laminated ply', colour: '', thickness: 18, ...SHEET, hasGrain: true, pricePerSheet: 0 },
  ],
  laminates: [],
  edgeBands: [
    { ...record(11), name: '0.8mm edge band', colour: '', thickness: 800, pricePerMetre: 0 },
    { ...record(12), name: '2mm edge band', colour: '', thickness: 2000, pricePerMetre: 0 },
  ],
  hardware: [
    { ...record(21), name: 'Soft-close hinge', kind: 'hinge', pricedPer: 'piece', price: 0 },
    { ...record(22), name: 'Handle', kind: 'handle', pricedPer: 'piece', price: 0 },
    { ...record(23), name: 'Drawer channel (pair)', kind: 'channel', pricedPer: 'piece', price: 0 },
    { ...record(24), name: 'Hanging rod', kind: 'rod', pricedPer: 'metre', price: 0 },
    { ...record(25), name: 'Sliding door fitting (per door)', kind: 'sliding', pricedPer: 'piece', price: 0 },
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
  labour: { mode: 'perSqft', rate: 0 },
  margin: 0,
  gst: 1800,
  sizePresets: {
    wardrobe: { widths: [900, 1200, 1500, 1800], heights: [2100, 2400], depths: [600] },
    kitchenBase: { widths: [450, 600, 800, 900], heights: [720], depths: [580] },
    tvUnit: { widths: [1200, 1500, 1800, 2100], heights: [450, 600], depths: [400] },
    custom: { widths: [600, 900, 1200, 1800], heights: [720, 1200, 2100], depths: [400, 580] },
  },
  company: {
    name: 'SquareFoot Innovations',
    address: '', gstin: '',
    stateCode: '27', // Maharashtra
    phone: '', email: '', bankName: '', accountName: '', accountNumber: '', ifsc: '', upiId: '',
    terms: '', hsn: '',
    quotationPrefix: 'QTN',
    billPrefix: 'SFI',
    billStart: { year: '', number: 1 },
  },
};
