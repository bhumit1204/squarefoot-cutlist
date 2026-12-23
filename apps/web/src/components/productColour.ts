import type { Order } from '@squarefoot/core';
import './productColour.css';

const COLOURS = 8;

/** The class that sets a product's colour in the drawings. */
export function productColour(order: Pick<Order, 'products'>, productId: string | null): string {
  const index = order.products.findIndex((p) => p.id === productId);
  return `product-colour--${index >= 0 && index < COLOURS ? index + 1 : 'other'}`;
}
