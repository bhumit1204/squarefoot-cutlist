import type { Order, Product } from './types';

/**
 * The code on the sticker of one unit in a job: 'JOB-001-7F3A-2' for the second one.
 * It uses the product's id, so it stays the same when another product is deleted.
 */
export const stickerCode = (order: Pick<Order, 'number'>, product: Pick<Product, 'id'>, unit: number): string =>
  `${order.number}-${product.id.slice(-4).toUpperCase()}-${unit}`;

/** The job number in a scanned code, or the text itself if it isn't one. */
export const jobNumberIn = (code: string): string => /^(.+)-[0-9A-F]{4}-\d+$/i.exec(code.trim())?.[1] ?? code.trim();
