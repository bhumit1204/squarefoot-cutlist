import {
  calculateCost, quotationAmounts, type CostBreakdown, type Customer, type OptimizeResult, type Order,
  type PricingMode, type Product, type QuotationAmounts,
} from '@squarefoot/core';

export interface JobPrice {
  cost: CostBreakdown;
  /** null without a customer, or if a product has no rate for sq.ft. pricing. */
  amounts: QuotationAmounts | null;
  /** The products that still need a rate. */
  noRate: Product[];
}

/** Only for a layout that has every panel on a sheet. Otherwise the price would be too low. */
export function priceJob(order: Order, layout: OptimizeResult, customer: Customer | undefined, pricing: PricingMode): JobPrice {
  const noRate = pricing === 'sqft' ? order.products.filter((p) => !p.sqftRate) : [];
  return {
    cost: calculateCost(order, layout),
    amounts: customer && noRate.length === 0 ? quotationAmounts(order, layout, customer, pricing) : null,
    noRate,
  };
}
