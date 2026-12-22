import {
  calculateCost, quotationAmounts, type CostBreakdown, type Customer, type OptimizeResult, type Order,
  type PricingMode, type Product, type QuotationAmounts,
} from '@squarefoot/core';

export interface JobPrice {
  cost: CostBreakdown;
  /** null if a product has no rate for sq.ft. pricing. */
  amounts: QuotationAmounts | null;
  /** The products that still need a rate. */
  noRate: Product[];
}

/** Until a customer's state is known, they are taken to be in the company's own. */
const stateFor = (order: Order, customer: Customer | undefined) =>
  customer?.stateCode || order.settingsSnapshot.company.stateCode;

/** Only for a layout that has every panel on a sheet. Otherwise the price would be too low. */
export function priceJob(order: Order, layout: OptimizeResult, customer: Customer | undefined, pricing: PricingMode): JobPrice {
  const noRate = pricing === 'sqft' ? order.products.filter((p) => !p.sqftRate) : [];
  return {
    cost: calculateCost(order, layout),
    amounts: noRate.length === 0
      ? quotationAmounts(order, layout, { stateCode: stateFor(order, customer) }, pricing)
      : null,
    noRate,
  };
}
