/** Whole millimetres. */
export type Mm = number;
/** Whole paise (100 paise = 1 rupee). */
export type Paise = number;
/** Whole microns (1000 = 1 mm). Only for edge band thickness, because 0.8 mm isn't a whole mm. */
export type Micron = number;
/** Hundredths of a percent, whole number: 18% = 1800. */
export type BasisPoints = number;

/** Every stored record has these, so records can be synced between devices later. */
export interface BaseRecord {
  id: string;
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601 */
  updatedAt: string;
}

/**
 * Makes the id and timestamps for a new record. The app passes this in, because
 * browsers, Electron and React Native don't generate UUIDs in the same way.
 */
export type NewRecord = () => BaseRecord;

// ---------- Settings ----------

export interface SheetMaterial extends BaseRecord {
  name: string;
  colour: string;
  thickness: Mm;
  /** The grain, if any, runs along the sheet length. */
  sheetLength: Mm;
  sheetWidth: Mm;
  hasGrain: boolean;
  pricePerSheet: Paise;
}

export interface EdgeBandType extends BaseRecord {
  name: string;
  thickness: Micron;
  pricePerMetre: Paise;
}

export type HardwareKind = 'hinge' | 'handle' | 'channel' | 'rod' | 'other';

export interface HardwareItem extends BaseRecord {
  name: string;
  kind: HardwareKind;
  /** Hanging rods are priced per metre, most other items per piece. */
  pricedPer: 'piece' | 'metre';
  price: Paise;
}

export type BackMethod = 'groove' | 'overlay' | 'inset';

export interface HingeStep {
  /** The step applies to doors up to and including this height. */
  upTo: Mm;
  count: number;
}

export interface CuttingRules {
  /** Saw blade width, lost at every cut. */
  kerf: Mm;
  /** Trimmed from each side of a new sheet before cutting. */
  edgeTrim: Mm;
  /** Gap around and between doors. */
  doorGap: Mm;
  backMethod: BackMethod;
  grooveDepth: Mm;
  /** Distance from the rear of the carcass to the groove. */
  grooveSetback: Mm;
  /** Total taken off each back panel dimension so that it slides in. */
  backClearance: Mm;
  /** Total taken off the shelf's side-to-side width so that it fits between panels. */
  shelfClearance: Mm;
  /** How far the shelf front sits behind the carcass front. */
  shelfSetback: Mm;
  /** Wardrobe plinth. */
  plinthHeight: Mm;
  /** Top rails of the kitchen base cabinet. */
  railWidth: Mm;
  /** If true, the cut size is the finished size less the edge band thickness. */
  deductEdgeBand: boolean;
  /** Shelves may lie across the grain, which often saves sheets. */
  shelvesCanTurn: boolean;
  /** Smaller leftovers count as waste. */
  minOffcutLength: Mm;
  minOffcutWidth: Mm;
  /** In order of height. Taller doors than the last step use `hingesAboveLastStep`. */
  hingeSteps: HingeStep[];
  hingesAboveLastStep: number;
}

/** Common sizes, offered as one-tap choices. Any other size can still be typed. */
export interface SizePresets {
  widths: Mm[];
  heights: Mm[];
  depths: Mm[];
}

export interface Settings extends BaseRecord {
  materials: SheetMaterial[];
  edgeBands: EdgeBandType[];
  hardware: HardwareItem[];
  rules: CuttingRules;
  labour: { mode: 'perSqft' | 'perUnit'; rate: Paise };
  margin: BasisPoints;
  gst: BasisPoints;
  sizePresets: Record<Product['type'], SizePresets>;
  company: { name: string; address: string; gstin: string; stateCode: string };
}

// ---------- Customers and products ----------

export interface Customer extends BaseRecord {
  name: string;
  phone: string;
  address: string;
  /** GST state code. Decides CGST + SGST or IGST. '' until it is known. */
  stateCode: string;
}

/**
 * Which panel dimension the grain runs along. A panel's `length` and `width` are
 * fixed by the product, so a horizontal grain on a door is 'width'.
 */
export type GrainDirection = 'length' | 'width' | 'none';

/** Only the fields that were changed. The rest still follow the product. */
export interface PanelEdit {
  name?: string;
  length?: Mm;
  width?: Mm;
  /** For all units of the product. */
  quantity?: number;
  grain?: GrainDirection;
  edges?: PanelEdges;
  /** Left out of the cut list. */
  removed?: boolean;
}

/** Which materials to use. Chosen once for the job, and copied to its products. */
export interface MaterialSet {
  carcassMaterialId: string;
  backMaterialId: string;
  shutterMaterialId: string;
  carcassEdgeBandId: string;
  shutterEdgeBandId: string;
}

export interface ProductBase extends BaseRecord, MaterialSet {
  name: string;
  width: Mm;
  height: Mm;
  /** Overall depth, shutters included. */
  depth: Mm;
  quantity: number;
  /** If true, a change to the job's materials leaves this product alone. */
  ownMaterials?: boolean;
  hingeId: string;
  handleId: string;
  /**
   * Changes made by hand to this product's panels, by panel `partKey`. They are kept here,
   * not only on the panel, so they survive when the panels are rebuilt after a size change.
   */
  panelEdits?: Record<string, PanelEdit>;
  /** For sq.ft. pricing. */
  sqftRate?: Paise;
}

export interface Wardrobe extends ProductBase {
  type: 'wardrobe';
  options: {
    /** 2 if it is left out, as in jobs from before this could be chosen. */
    doors?: 2 | 3 | 4;
    shelves: number;
    rodId: string;
  };
}

export interface KitchenBase extends ProductBase {
  type: 'kitchenBase';
  options: { doors: 1 | 2; shelves: number };
}

export interface TvUnit extends ProductBase {
  type: 'tvUnit';
  options: { openShelves: number };
}

export type Product = Wardrobe | KitchenBase | TvUnit;

// ---------- Panels and hardware ----------

/** Edge band ids. l1 and l2 are the edges along the length, w1 and w2 along the width. */
export interface PanelEdges {
  l1?: string;
  l2?: string;
  w1?: string;
  w2?: string;
}

export interface Panel extends BaseRecord {
  /** null for a panel added by hand. */
  productId: string | null;
  /** Names the part within its product, e.g. 'door'. null for a panel added by hand. */
  partKey: string | null;
  name: string;
  /** Finished size. Use `cutSize` for the size to saw. */
  length: Mm;
  width: Mm;
  thickness: Mm;
  materialId: string;
  /** For all units of the product. */
  quantity: number;
  grain: GrainDirection;
  edges: PanelEdges;
  source: 'template' | 'edited' | 'manual';
}

export interface HardwareUse {
  hardwareId: string;
  /** Pieces, for all units of the product. */
  quantity: number;
  /** Length of each piece, for hardware priced per metre. */
  length?: Mm;
}

/** Added to the finished size of every panel of one material. Can be negative. */
export interface SizeAdjustment {
  materialId: string;
  length: Mm;
  width: Mm;
}

export interface Order extends BaseRecord {
  number: string;
  /** null until a customer is chosen. */
  customerId: string | null;
  /** For new products, and all products without `ownMaterials`. */
  materials: MaterialSet;
  products: Product[];
  /** Before `sizeAdjustments`. Use `orderToCut` for the sizes to make. */
  panels: Panel[];
  sizeAdjustments: SizeAdjustment[];
  extraHardware: HardwareUse[];
  /** Copied when the order is made, so later rate changes don't alter old quotes. */
  settingsSnapshot: Settings;
}

// ---------- Sheet layouts ----------

/** A rectangle on a sheet. x and `length` run along the sheet length, y and `width` across it. */
export interface SheetRect {
  x: Mm;
  y: Mm;
  length: Mm;
  width: Mm;
}

/** One cut piece. Its size is the cut size, as it lies on the sheet. */
export interface Placement extends SheetRect {
  panelId: string;
  /** True if the panel's length runs across the sheet. */
  rotated: boolean;
}

export interface SheetLayout {
  materialId: string;
  /** 1 for the first sheet of the material. */
  sheetNumber: number;
  placements: Placement[];
  /** Leftovers big enough to keep, largest first. */
  offcuts: SheetRect[];
}

export interface SheetUsage {
  sheets: number;
  /** Share of the full sheets that ends up in panels. */
  utilisation: BasisPoints;
  /** Everything else, usable offcuts included. */
  wastage: BasisPoints;
  /** Usable offcuts as a share of the full sheets. Part of `wastage`. */
  usableOffcuts: BasisPoints;
}

export interface MaterialUsage extends SheetUsage {
  materialId: string;
}

export interface UnplacedPanel {
  panelId: string;
  quantity: number;
  reason: string;
}

export interface OptimizeResult {
  sheets: SheetLayout[];
  perMaterial: MaterialUsage[];
  /** Panels that don't fit on a sheet. Show these to the user, as they are missing from `sheets`. */
  unplaced: UnplacedPanel[];
}

// ---------- Costing ----------

export interface SheetCost {
  materialId: string;
  sheets: number;
  amount: Paise;
}

export interface EdgeBandLength {
  edgeBandId: string;
  length: Mm;
}

export interface EdgeBandCost extends EdgeBandLength {
  amount: Paise;
}

export interface HardwareCost {
  hardwareId: string;
  quantity: number;
  /** Total length, for hardware priced per metre. */
  length?: Mm;
  amount: Paise;
}

export interface CostBreakdown {
  sheets: SheetCost[];
  edgeBands: EdgeBandCost[];
  hardware: HardwareCost[];
  labour: Paise;
  /** Everything above added up. */
  cost: Paise;
  margin: Paise;
  /** Cost plus margin, before GST. */
  price: Paise;
  /** False if some panels fit on no sheet, so their board is missing from the cost. */
  complete: boolean;
}

/** 'cost' charges cost plus margin. 'sqft' charges front area × the product's rate. */
export type PricingMode = 'cost' | 'sqft';

export interface QuotationLine {
  /** null for the line that covers hand-added panels and hardware. */
  productId: string | null;
  description: string;
  quantity: number;
  /** Front area of one unit in hundredths of a sq.ft. 0 for hand-added items. */
  sqftHundredths: number;
  /** Set in 'sqft' mode. */
  sqftRate?: Paise;
  amount: Paise;
}

/** Either cgst and sgst are used, or igst. */
export interface GstSplit {
  kind: 'sameState' | 'otherState';
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
  total: Paise;
}

/** The amounts on a quotation or bill. */
export interface QuotationAmounts {
  pricing: PricingMode;
  lines: QuotationLine[];
  /** The lines added up, before GST. */
  taxable: Paise;
  gst: GstSplit;
  /** Added to reach a whole rupee. Can be negative. */
  roundOff: Paise;
  total: Paise;
}
