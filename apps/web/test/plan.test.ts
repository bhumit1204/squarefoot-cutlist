import {
  addDivider, toCustom,
} from '@squarefoot/core';
import { sampleOrder, sampleSettings } from '@squarefoot/core/samples';
import { expect, test } from 'vitest';
import { nearest, planOf, snap } from '../src/pages/job/builder/plan';

let n = 0;
const newRecord = () => ({ id: `r${n++}`, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });
const wardrobe = toCustom(sampleOrder.products.find((p) => p.type === 'wardrobe')!, sampleSettings, newRecord);

test('a dropped board leaves a round size before it, or goes to the exact middle', () => {
  // Space from 100 to 1100. A board of 18 with its middle at 393 starts at 384, so 284 after the start: 280.
  expect(snap(393, 100, 1100, 18, 'mm')).toBe(100 + 280 + 9);
  expect(snap(610, 100, 1100, 18, 'mm')).toBe(600);
});

test('the drawing has the shelves and partition of the wardrobe', () => {
  const plan = planOf(wardrobe, sampleSettings)!;
  expect(plan.dividers.filter((d) => d.kind === 'partition')).toHaveLength(1);
  // The loft shelf and 4 shelves
  expect(plan.dividers.filter((d) => d.kind === 'shelf')).toHaveLength(5);
  expect(plan.leaves).toHaveLength(7);
});

test('a point on a board belongs to the opening next to it', () => {
  const plan = planOf(wardrobe, sampleSettings)!;
  const shelf = plan.dividers.find((d) => d.kind === 'shelf')!;
  const area = plan.sections.get(nearest(plan, shelf.x + 10, shelf.y + 1))!;
  expect(area.y + area.height).toBe(shelf.y);
});

test('a shelf dropped in an opening ends up where it was dropped', () => {
  const plan = planOf(wardrobe, sampleSettings)!;
  const id = plan.leaves.reduce((a, b) => (plan.sections.get(a)!.height > plan.sections.get(b)!.height ? a : b));
  const area = plan.sections.get(id)!;
  const next = planOf(addDivider(wardrobe, sampleSettings, id, 'rows', 309, newRecord), sampleSettings)!;
  const added = next.dividers.find((d) => d.kind === 'shelf' && d.y > area.y && d.y < area.y + area.height && d.x === area.x)!;
  expect(added.y).toBe(area.y + 300);
});
