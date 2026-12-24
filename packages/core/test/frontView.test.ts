import { describe, expect, test } from 'vitest';
import { frontView } from '../src';
import { sampleOrder } from '../src/samples';

describe('front view', () => {
  test.each(sampleOrder.products.map((p) => [p.name, p] as const))('%s shows its doors, all within the product', (_, product) => {
    const shapes = frontView(product, sampleOrder.settingsSnapshot);
    expect(shapes[0]).toEqual({ part: 'body', box: { x: 0, y: 0, width: product.width, height: product.height } });
    expect(shapes.filter((s) => s.part === 'door').length).toBeGreaterThan(0);
    expect(shapes.filter((s) => s.part === 'handle').length).toBe(shapes.filter((s) => s.part === 'door').length);
    for (const { box, line } of shapes) {
      const [x1, x2, y1, y2] = box ? [box.x, box.x + box.width, box.y, box.y + box.height] : [line.x1, line.x2, line.y1, line.y2];
      expect(Math.min(x1, y1)).toBeGreaterThanOrEqual(0);
      expect(x2).toBeLessThanOrEqual(product.width);
      expect(y2).toBeLessThanOrEqual(product.height);
    }
  });

  test('a product that can’t be made is only an outline', () => {
    expect(frontView({ ...sampleOrder.products[0]!, width: 1 }, sampleOrder.settingsSnapshot)).toHaveLength(1);
  });
});
