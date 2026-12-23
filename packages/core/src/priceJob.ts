import { calculateCost } from './costing/cost';
import { quotationAmounts } from './costing/quotation';
import type { CostBreakdown, Customer, OptimizeResult, Order, PricingMode, Product, QuotationAmounts } from './types';

export interface JobPrice {
  cost: CostBreakdown;
  /** null if a product has no rate for sq.ft. pricing. */
  amounts: QuotationAmounts | null;
  /** The products that still need a rate. */
  noRate: Product[];
}

/** Until a customer's state is known, they are taken to be in the company's own. */
const stateFor = (order: Order, customer: Pick<Customer, 'stateCode'> | undefined) =>
  customer?.stateCode || order.settingsSnapshot.company.stateCode;

/** The products without a price for sq.ft. pricing. */
const withoutRate = (order: Order, pricing: PricingMode) =>
  pricing === 'sqft' ? order.products.filter((p) => !p.sqftRate && !p.fixedPrice) : [];

/**
 * Only for a layout that has every panel on a sheet. Otherwise the price would be too low.
 * @param order from `orderToCut`
 */
export function priceJob(
  order: Order, layout: OptimizeResult, customer: Pick<Customer, 'stateCode'> | undefined, pricing: PricingMode,
): JobPrice {
  const noRate = withoutRate(order, pricing);
  return {
    cost: calculateCost(order, layout),
    amounts: noRate.length === 0
      ? quotationAmounts(order, layout, { stateCode: stateFor(order, customer) }, pricing)
      : null,
    noRate,
  };
}

/** Why a job's document can't be made yet, or null. */
export function jobProblem(order: Order, layout: OptimizeResult, pricing: PricingMode): string | null {
  if (order.panels.length === 0) return 'Add a product first';
  if (layout.unplaced.length > 0) return 'Some panels don’t fit on a sheet';
  const noRate = withoutRate(order, pricing);
  return noRate.length > 0 ? `Enter a sq.ft. rate for ${noRate.map((p) => p.name).join(', ')}` : null;
}
