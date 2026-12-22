import { cutSize } from '../cutSize';
import { buildHardware } from '../products/build';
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
function costShares(order: PricedOrder, layout: OptimizeResult) {
  const settings = order.settingsSnapshot;
  const boardArea = (panel: Panel) => {
    const { length, width } = cutSize(panel, settings.edgeBands, settings.rules);
    return length * width * panel.quantity;
  };

  // What one mm² of panel costs, with the waste on the sheets spread over all panels.
  const pricePerMm2 = new Map(
    layout.perMaterial.map(({ materialId, sheets }) => {
      const area = order.panels
        .filter((p) => p.materialId === materialId)
        .reduce((total, p) => total + boardArea(p), 0);
      return [materialId, area === 0 ? 0 : (sheets * sheetPrice(materialId, settings)) / area];
    }),
  );
  const panelCost = (panels: Panel[]) =>
    panels.reduce((total, p) => total + boardArea(p) * (pricePerMm2.get(p.materialId) ?? 0), 0) +
    edgeBandLengths(panels).reduce((total, band) => total + edgeBandAmount(band, settings), 0);

  const products = order.products.map(
    (product) =>
      panelCost(order.panels.filter((p) => p.productId === product.id)) +
      buildHardware(product, settings).reduce((total, use) => total + hardwareAmount(use, settings), 0) +
      labourAmount(product, settings),
  );
  const extras =
    panelCost(order.panels.filter((p) => p.productId === null)) +
    order.extraHardware.reduce((total, use) => total + hardwareAmount(use, settings), 0);
  return { products, extras };
}

/** @param layout the result of `optimize` for this order's panels and settings */
export function quotationAmounts(
  order: PricedOrder,
  layout: OptimizeResult,
  customer: Pick<Customer, 'stateCode'>,
  pricing: PricingMode,
): QuotationAmounts {
  const settings = order.settingsSnapshot;
  const shares = costShares(order, layout);
  const hasExtras = order.extraHardware.length > 0 || order.panels.some((p) => p.productId === null);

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
      if (!product.sqftRate) throw new Error(`${product.name} needs a sq.ft. rate`);
      const line = lines[i]!;
      line.sqftRate = product.sqftRate;
      line.amount = Math.round((line.sqftHundredths * line.quantity * product.sqftRate) / 100);
    });
    if (hasExtras) {
      lines.at(-1)!.amount = Math.round((shares.extras * (10_000 + settings.margin)) / 10_000);
    }
  }

  const taxable = lines.reduce((total, line) => total + line.amount, 0);
  const gst = splitGst(taxable, settings.gst, settings.company.stateCode, customer.stateCode);
  const exact = taxable + gst.total;
  const total = Math.round(exact / 100) * 100;
  return { pricing, lines, taxable, gst, roundOff: total - exact, total };
}
