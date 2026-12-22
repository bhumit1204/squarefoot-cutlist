import { saveProduct } from '../changeJob';
import { calculateCost } from '../costing/cost';
import { createProduct } from '../createProduct';
import { cutSize } from '../cutSize';
import { optimize } from '../optimizer/optimize';
import { orderProblems } from '../order';
import { orderToCut } from '../sizeAdjust';
import { checkBuild } from './buildCheck';
import { withWidth } from '../wardrobeDoors';
import type { Mm, NewRecord, OptimizeResult, Order, Paise, Panel, Product, Settings, SizePresets } from '../types';

export type Side = 'width' | 'height' | 'depth';

/** Something that could be done to a job. */
export type Change =
  | { kind: 'resize'; productId: string; side: Side; from: Mm; to: Mm }
  | { kind: 'add'; product: Product };

/** A change, and what it does to the job, worked out with a real sheet layout. */
export interface Idea {
  change: Change;
  /** Extra sheets. Less than 0 if it saves some. */
  sheets: number;
  /** Extra cost before margin and GST. Less than 0 if it saves money. */
  cost: Paise;
}

/** An idea to add a product, next to what it takes to make it as a job of its own. */
export interface AddIdea extends Idea {
  change: Extract<Change, { kind: 'add' }>;
  alone: { sheets: number; cost: Paise };
}

export interface Ideas {
  /** Slightly smaller sizes that need fewer sheets, best first. */
  save: Idea[];
  /** Larger sizes that need no more sheets, cheapest first. */
  grow: Idea[];
  /** Products that cost less with this job than on their own, the largest difference first. */
  add: AddIdea[];
}

/** What to look for, in one go. The order of the changes matters, as a search for a size stops at the first that works. */
export type Search =
  | { goal: 'save' | 'grow'; changes: Change[] }
  | { goal: 'add'; changes: AddIdea['change'][] };

/** Small enough that a customer may agree to them. The smallest that works is best. */
const SHRINK: Mm[] = [-10, -20, -30, -50, -80, -100];
/** Clothes hangers need nearly all of a wardrobe's depth, and a TV unit has to hold its set-top box. */
const MOST_OFF_DEPTH: Mm = 30;
/** The largest that works is best. */
const GROW: Mm[] = [200, 150, 100, 50];
/** The height and depth of a kitchen base follow the worktop, so those stay. */
const SIDES: Record<Product['type'], Side[]> = {
  wardrobe: ['width', 'height', 'depth'],
  kitchenBase: ['width'],
  tvUnit: ['width', 'height', 'depth'],
};
/** Trying every product of a very large job would take too long. */
const MOST_PRODUCTS = 12;
const MOST_SHOWN = 5;

/** A wardrobe may get another number of doors with its width. */
export const resized = (product: Product, side: Side, to: Mm): Product =>
  side === 'width' ? withWidth(product, to) : { ...product, [side]: to };

export function applyChange(order: Order, change: Change, newRecord: NewRecord): Order {
  if (change.kind === 'add') return saveProduct(order, change.product, newRecord);
  const product = order.products.find((p) => p.id === change.productId);
  if (!product) throw new Error('This product is no longer in the job');
  const { updatedAt } = newRecord();
  return saveProduct(order, { ...resized(product, change.side, change.to), updatedAt }, newRecord);
}

/**
 * Works out what jobs need. Each material is laid out on its own, and the result kept, as most
 * changes leave some materials as they were.
 */
function measurer() {
  const known = new Map<string, OptimizeResult>();
  const layoutOf = (panels: Panel[], settings: Settings) => {
    const key = JSON.stringify(panels.map((p) => [p.materialId, p.length, p.width, p.quantity, p.grain, p.edges]));
    const layout = known.get(key) ?? optimize(panels, settings);
    known.set(key, layout);
    return layout;
  };

  /**
   * @param mostSheets gives up without a layout if the board area alone needs more
   * @returns null if it needs more, can't be made or doesn't fit on the sheets
   */
  return (order: Order, mostSheets = Infinity): { sheets: number; cost: Paise } | null => {
    if (orderProblems(order).length > 0) return null;
    const cut = orderToCut(order);
    const settings = cut.settingsSnapshot;
    const groups = [...new Set(cut.panels.map((p) => p.materialId))].map((id) => cut.panels.filter((p) => p.materialId === id));
    if (groups.reduce((total, panels) => total + fewestSheets(panels, settings), 0) > mostSheets) return null;

    const layouts = groups.map((panels) => layoutOf(panels, settings));
    const layout: OptimizeResult = {
      sheets: layouts.flatMap((l) => l.sheets),
      perMaterial: layouts.flatMap((l) => l.perMaterial),
      unplaced: layouts.flatMap((l) => l.unplaced),
    };
    if (layout.unplaced.length > 0) return null;
    return { sheets: layout.sheets.length, cost: calculateCost(cut, layout).cost };
  };
}

/** The sheets of one material that would do if there was no waste at all. */
function fewestSheets(panels: Panel[], settings: Settings): number {
  const { sheetLength, sheetWidth } = settings.materials.find((m) => m.id === panels[0]!.materialId)!;
  const trim = 2 * settings.rules.edgeTrim;
  const area = panels.reduce((total, panel) => {
    const { length, width } = cutSize(panel, settings.edgeBands, settings.rules);
    return total + length * width * panel.quantity;
  }, 0);
  return Math.ceil(area / ((sheetLength - trim) * (sheetWidth - trim)));
}

/** Everything worth trying on a job. Leaves out what would give doors or shelves that may sag. */
export function planSearches(
  order: Order, presets: Record<Product['type'], SizePresets>, newRecord: NewRecord, remembered: Product[] = [],
): Search[] {
  const sizes = order.products.slice(0, MOST_PRODUCTS).flatMap((product) =>
    SIDES[product.type].flatMap((side) => {
      const resize = (mm: Mm): Change => ({
        kind: 'resize', productId: product.id, side, from: product[side], to: product[side] + mm,
      });
      const save: Search = { goal: 'save', changes: SHRINK.filter((mm) => side !== 'depth' || -mm <= MOST_OFF_DEPTH).map(resize) };
      const wider = GROW.filter((mm) =>
        side !== 'width' || checkBuild(withWidth(product, product.width + mm), order.settingsSnapshot).length === 0);
      // A deeper cabinet is seldom wanted.
      return side === 'depth' ? [save] : [save, { goal: 'grow', changes: wider.map(resize) } satisfies Search];
    }),
  );
  const adds = (Object.keys(presets) as Product['type'][]).map((type): Search => {
    const product = createProduct(type, order.products, order.settingsSnapshot, newRecord, { materials: order.materials, remembered });
    const { widths } = presets[type];
    return {
      goal: 'add',
      changes: (widths.length > 0 ? widths : [product.width])
        .filter((width) => checkBuild(withWidth(product, width), order.settingsSnapshot).length === 0)
        .map((width) => ({ kind: 'add', product: withWidth(product, width) })),
    };
  });
  return [...sizes, ...adds];
}

export type SearchResult = { goal: 'save' | 'grow'; ideas: Idea[] } | { goal: 'add'; ideas: AddIdea[] };

/**
 * Gives a function that tries the changes of a search on the job, and returns the best one if it
 * is of any use. It is slow, so not for the main thread. Use one for all searches, as it reuses layouts.
 * @returns null if the job itself has no layout yet
 */
export function ideaFinder(order: Order, newRecord: NewRecord): ((search: Search) => SearchResult) | null {
  const measure = measurer();
  const now = measure(order);
  if (!now) return null;
  const tryOut = (change: Change, mostSheets?: number): Idea | null => {
    const then = measure(applyChange(order, change, newRecord), mostSheets);
    return then && { change, sheets: then.sheets - now.sheets, cost: then.cost - now.cost };
  };
  const nothing: Order = { ...order, products: [], panels: [], extraHardware: [], sizeAdjustments: [] };

  return (search) => {
    if (search.goal === 'add') {
      const found = search.changes.flatMap((change): AddIdea[] => {
        const idea = tryOut(change);
        const alone = measure(applyChange(nothing, change, newRecord));
        return idea && alone && idea.cost < alone.cost ? [{ ...idea, change, alone }] : [];
      });
      return { goal: 'add', ideas: found.sort(byDifference).slice(0, 1) };
    }
    const saving = search.goal === 'save';
    const mostSheets = saving ? now.sheets - 1 : now.sheets;
    for (const change of search.changes) {
      const idea = tryOut(change, mostSheets);
      if (idea && now.sheets + idea.sheets <= mostSheets && (!saving || idea.cost < 0)) {
        return { goal: search.goal, ideas: [idea] };
      }
    }
    return { goal: search.goal, ideas: [] };
  };
}

/** Puts the results of all searches together, best first. */
export function rankIdeas(results: SearchResult[]): Ideas {
  const sizes = (goal: 'save' | 'grow') =>
    results.flatMap((r) => (r.goal === goal ? r.ideas : [])).sort((a, b) => a.cost - b.cost).slice(0, MOST_SHOWN);
  return {
    save: sizes('save'),
    grow: sizes('grow'),
    add: results.flatMap((r) => (r.goal === 'add' ? r.ideas : [])).sort(byDifference),
  };
}

/** How much less it costs with the job than on its own. */
const difference = (idea: AddIdea) => idea.alone.cost - idea.cost;
const byDifference = (a: AddIdea, b: AddIdea) => difference(b) - difference(a);
