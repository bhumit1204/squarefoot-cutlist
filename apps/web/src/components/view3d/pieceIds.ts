import { productModel, type Product, type Settings } from '@squarefoot/core';

/** Names one piece of a unit, by its part and its place among the pieces of that part. */
export const pieceId = (productId: string, partKey: string, index: number) => `${productId}/${partKey}/${index}`;

/** The pieces of one part, also if they are listed separately in the cut list. */
export function partPieceIds(product: Product, settings: Settings, partKey: string): string[] {
  const counts = new Map<string, number>();
  try {
    return productModel(product, settings).pieces.flatMap(({ partKey: key }) => {
      const index = counts.get(key) ?? 0;
      counts.set(key, index + 1);
      return key === partKey || key.split('#')[0] === partKey ? [pieceId(product.id, key, index)] : [];
    });
  } catch {
    return [];
  }
}
