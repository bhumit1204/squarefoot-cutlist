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

/** Sunmica: a thin decorative sheet that is glued on a board. */
export interface Laminate extends BaseRecord {
  name: string;
  colour: string;
  thickness: Micron;
  sheetLength: Mm;
  sheetWidth: Mm;
  /** The pattern, if it has a direction, runs along the sheet length. */
  hasGrain: boolean;
  pricePerSheet: Paise;
}

export interface EdgeBandType extends BaseRecord {
  name: string;
  /** Colour or finish. '' if it doesn't matter. */
  colour: string;
  thickness: Micron;
  pricePerMetre: Paise;
}

export type HardwareKind = 'hinge' | 'handle' | 'channel' | 'rod' | 'sliding' | 'other';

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
  /** Counts sunmica in the thickness of the boards, so that the parts still fit together. */
  allowForLaminate: boolean;
  /** Added to both sizes of each sunmica piece. It is trimmed flush after gluing. */
  laminateAllowance: Mm;
  /** Space for the channel, on each side of a drawer box. */
  drawerSideGap: Mm;
  /** How much lower the drawer box is than its opening. */
  drawerHeightGap: Mm;
  /** Least space behind a drawer box. */
  drawerRearGap: Mm;
  /** Channels are sold in steps of this length, so drawer boxes are too. */
  drawerDepthStep: Mm;
  /** Groove for the drawer bottom, in all four sides of the box. */
  drawerGrooveDepth: Mm;
  /** How far sliding doors pass over each other. */
  slidingOverlap: Mm;
  /** Taken off the height of sliding doors for the tracks and rollers. */
  slidingHeightGap: Mm;
  /** Depth at the front that the tracks need, so what is behind them is shallower. */
  slidingDepth: Mm;
}

/** How sizes are typed and shown. They are always stored in whole mm. */
export type LengthUnit = 'mm' | 'cm' | 'inch' | 'feet';

/** Common sizes, offered as one-tap choices. Any other size can still be typed. */
export interface SizePresets {
  widths: Mm[];
  heights: Mm[];
  depths: Mm[];
}

/** Printed on documents. Empty texts are left out. */
export interface Company {
  name: string;
  address: string;
  gstin: string;
  stateCode: string;
  phone: string;
  email: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  /** One per line. */
  terms: string;
  /** For everything made, such as furniture. */
  hsn: string;
  quotationPrefix: string;
  billPrefix: string;
  /** For bills already made elsewhere this financial year: the app goes on from this number. */
  billStart: { year: string; number: number };
}

export interface Settings extends BaseRecord {
  units: LengthUnit;
  materials: SheetMaterial[];
  laminates: Laminate[];
  edgeBands: EdgeBandType[];
  hardware: HardwareItem[];
  rules: CuttingRules;
  labour: { mode: 'perSqft' | 'perUnit'; rate: Paise };
  margin: BasisPoints;
  gst: BasisPoints;
  sizePresets: Record<Product['type'], SizePresets>;
  company: Company;
  /** Only without rates: changes when they do, so that a job can still tell that Setup has changed. */
  ratesId?: string;
}

// ---------- Customers and products ----------

export interface Customer extends BaseRecord {
  name: string;
  phone: string;
  address: string;
  /** GST state code. Decides CGST + SGST or IGST. '' until it is known. */
  stateCode: string;
  /** For a business customer. */
  gstin?: string;
  /** Doesn't want messages about how far a job is. */
  noUpdates?: boolean;
}

/**
 * Which panel dimension the grain runs along. A panel's `length` and `width` are
 * fixed by the product, so a horizontal grain on a door is 'width'.
 */
export type GrainDirection = 'length' | 'width' | 'none';

/** Laminate ids for the two faces of a panel. A side without one is left bare. */
export interface PanelFaces {
  /** The front of a door, the top of a shelf, the outside of a side. */
  outer?: string;
  inner?: string;
}
export type PanelFace = keyof PanelFaces;

/** The three kinds of board that a product is made of. */
export type BoardRole = 'carcass' | 'back' | 'shutter';

/** Only the fields that were changed. The rest still follow the product. */
export interface PanelEdit {
  materialId?: string;
  faces?: PanelFaces;
  name?: string;
  length?: Mm;
  width?: Mm;
  /** For all units of the product. */
  quantity?: number;
  grain?: GrainDirection;
  edges?: PanelEdges;
  /** Left out of the cut list. */
  removed?: boolean;
  /**
   * Each piece has a line of its own, so that they can differ. Their edits are kept under
   * the part's key with a number: 'door#1', 'door#2'.
   */
  separate?: boolean;
}

/** Which materials to use. Chosen once for the job, and copied to its products. */
export interface MaterialSet {
  carcassMaterialId: string;
  backMaterialId: string;
  shutterMaterialId: string;
  carcassEdgeBandId: string;
  shutterEdgeBandId: string;
  /** Sunmica for each kind of board. None where it is left out. */
  finish?: Partial<Record<BoardRole, PanelFaces>>;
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
  /** From the products list: what one unit is sold for, before GST, whatever it costs to make. */
  fixedPrice?: Paise;
}

export interface Wardrobe extends ProductBase {
  type: 'wardrobe';
  options: {
    /** 2 if it is left out, as in jobs from before this could be chosen. */
    doors?: 2 | 3 | 4;
    shelves: number;
    /** Where the bay with the shelves is. 'middle' needs 3 doors. On the right if left out. */
    shelvesOn?: 'left' | 'middle' | 'right';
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

export type SectionFront =
  | { kind: 'hinged'; doors: 1 | 2; /** Where a single door is hinged. */ hinge?: 'left' | 'right' }
  | { kind: 'sliding'; doors: 2 | 3 };

/** An opening in a custom product. It is either split into more openings, or holds something. */
export interface Section {
  id: string;
  /** Its share of the space next to the others in the split. In mm once a divider was moved. */
  size: number;
  /** Doors over the whole section, whatever is inside it. */
  front?: SectionFront;
  /** With partitions between columns, and shelves between rows. Rows go from top to bottom. */
  split?: { into: 'columns' | 'rows'; sections: Section[] };
  /** Drawers above each other that fill the section. Only without a split. */
  drawers?: number;
  /** A hanging rod. Only without a split. */
  rod?: boolean;
}

/** Designed by the user: a box with anything inside. */
export interface CustomProduct extends ProductBase {
  type: 'custom';
  options: {
    root: Section;
    /** Between the sides, over them, or two rails for a countertop. */
    top: 'between' | 'over' | 'rails';
    plinth: boolean;
    /** '' if Setup has none. Only needed for a product that uses them. */
    rodId: string;
    channelId: string;
    slidingId: string;
  };
}

export type Product = Wardrobe | KitchenBase | TvUnit | CustomProduct;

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
  faces?: PanelFaces;
  source: 'template' | 'edited' | 'manual';
  /** For a panel added by hand: what it is for. Its cost goes to that product. */
  belongsTo?: { productId: string; partKey: string | null };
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
  /** Leftovers from stock to cut this job from first. They don't change its price. */
  stockOffcuts?: StockOffcut[];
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
  /** Set for a piece of sunmica: the side of the panel it goes on. */
  face?: PanelFace;
  /** True if the panel's length runs across the sheet. */
  rotated: boolean;
}

/** A leftover piece kept in stock. Like on a sheet, `length` runs along the grain. */
export interface StockOffcut {
  id: string;
  materialId: string;
  length: Mm;
  width: Mm;
}

export interface SheetLayout {
  /** A board or a laminate. See `sheetType`. */
  materialId: string;
  /** 1 for the first sheet of the material. Offcuts from stock come after the whole sheets. */
  sheetNumber: number;
  /** Set if this is a leftover from stock and not a whole sheet. */
  stockOffcut?: StockOffcut;
  placements: Placement[];
  /** Leftovers big enough to keep, largest first. */
  offcuts: SheetRect[];
}

export interface SheetUsage {
  /** Whole sheets. */
  sheets: number;
  /** Share of the sheets, and of the offcuts from stock, that ends up in panels. */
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
  /** Set for a piece of sunmica. */
  face?: PanelFace;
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
