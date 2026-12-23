import { buildHardware } from '../products/build';
import { blanksOf } from '../sheets';
import type {
  Customer, OptimizeResult, Panel, PricingMode, QuotationAmounts, QuotationLine,
} from '../types';
import { allocate } from './allocate';
import { sqftHundredths } from './area';
import { calculateCost, type PricedOrder } from './cost';
import { edgeBandLengths } from './edgeBand';
import { splitGst } from './gst';
import { edgeBandAmount, hardwareAmount, labourAmount, sheetPrice } from './rates';

/** What each product, and the hand-added items, contribute to the job's cost. In unrounded paise. */
function costShares(order: PricedOrder, layout: OptimizeResult, pricing: PricingMode) {
  const settings = order.settingsSnapshot;
  /** The area of each kind of sheet that goes into some panels. */
  const areas = (panels: Panel[]) => {
    const total = new Map<string, number>();
    for (const { panel, materialId, length, width } of panels.flatMap((p) => blanksOf(p, settings))) {
      total.set(materialId, (total.get(materialId) ?? 0) + length * width * panel.quantity);
    }
    return total;
  };

  // What one mm² costs, with the waste on the sheets spread over all panels.
  const allAreas = areas(order.panels);
  const pricePerMm2 = new Map(
    layout.perMaterial.map(({ materialId, sheets }) => {
      const area = allAreas.get(materialId) ?? 0;
      return [materialId, area === 0 ? 0 : (sheets * sheetPrice(materialId, settings)) / area];
    }),
  );
  const panelCost = (panels: Panel[]) =>
    [...areas(panels)].reduce((total, [id, area]) => total + area * (pricePerMm2.get(id) ?? 0), 0) +
    edgeBandLengths(panels).reduce((total, band) => total + edgeBandAmount(band, settings), 0);

  // The sq.ft. rate covers a standard product, so panels added to it are charged on top.
  const productOf = (panel: Panel) =>
    panel.productId ?? (pricing === 'cost' ? (panel.belongsTo?.productId ?? null) : null);

  const products = order.products.map(
    (product) =>
      panelCost(order.panels.filter((p) => productOf(p) === product.id)) +
      buildHardware(product, settings).reduce((total, use) => total + hardwareAmount(use, settings), 0) +
      labourAmount(product, settings),
  );
  const extras =
    panelCost(order.panels.filter((p) => productOf(p) === null)) +
    order.extraHardware.reduce((total, use) => total + hardwareAmount(use, settings), 0);
  const hasExtras = order.extraHardware.length > 0 || order.panels.some((p) => productOf(p) === null);
  return { products, extras, hasExtras };
}

/** @param layout the result of `optimize` for this order's panels and settings */
export function quotationAmounts(
  order: PricedOrder,
  layout: OptimizeResult,
  customer: Pick<Customer, 'stateCode'>,
  pricing: PricingMode,
): QuotationAmounts {
  const settings = order.settingsSnapshot;
  const shares = costShares(order, layout, pricing);
  const { hasExtras } = shares;

  const lines: QuotationLine[] = order.products.map((product) => ({
    productId: product.id,
    description: product.name,
    quantity: product.quantity,
    sqftHundredths: sqftHundredths(product.width, product.height),
    amount: 0,
  }));
  if (hasExtras) {
    lines.push({ productId: null, description: 'Additional items', quantity: 1, sqftHundredths: 0, amount: 0 });
  }

  if (pricing === 'cost') {
    const weights = hasExtras ? [...shares.products, shares.extras] : shares.products;
    const amounts = allocate(calculateCost(order, layout).price, weights);
    lines.forEach((line, i) => (line.amount = amounts[i]!));
  } else {
    order.products.forEach((product, i) => {
      if (product.fixedPrice) return;
      if (!product.sqftRate) throw new Error(`${product.name} needs a sq.ft. rate`);
      const line = lines[i]!;
      line.sqftRate = product.sqftRate;
      line.amount = Math.round((line.sqftHundredths * line.quantity * product.sqftRate) / 100);
    });
    if (hasExtras) {
      lines.at(-1)!.amount = Math.round((shares.extras * (10_000 + settings.margin)) / 10_000);
    }
  }

  // What the others cost isn't affected.
  order.products.forEach((product, i) => {
    if (product.fixedPrice) lines[i]!.amount = product.fixedPrice * product.quantity;
  });

  const taxable = lines.reduce((total, line) => total + line.amount, 0);
  const gst = splitGst(taxable, settings.gst, settings.company.stateCode, customer.stateCode);
  const exact = taxable + gst.total;
  const total = Math.round(exact / 100) * 100;
  return { pricing, lines, taxable, gst, roundOff: total - exact, total };
}
