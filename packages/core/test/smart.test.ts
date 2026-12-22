import { describe, expect, it } from 'vitest';
import {
  applyChange, calculateCost, changeFitsRoom, checkBuild, checkSite, emptyOrder, ideaFinder, optimize, orderToCut, planSearches, rankIdeas,
  sampleOrder, sampleSettings, saveProduct, type Ideas, type Order, type Product, type Site,
} from '../src';
import { fitsInside } from '../src/smart/siteCheck';
import { kitchen, recordFactory, tvUnit, wardrobe } from './helpers';

const newRecord = recordFactory();
const job = (...products: Product[]) =>
  products.reduce((o, p) => saveProduct(o, p, newRecord), emptyOrder('JOB-001', sampleSettings, newRecord));

function ideasFor(order: Order): Ideas {
  const find = ideaFinder(order, newRecord)!;
  return rankIdeas(planSearches(order, sampleSettings.sizePresets, newRecord).map(find));
}
/** As the rest of the app works it out. */
function whole(order: Order) {
  const cut = orderToCut(order);
  const layout = optimize(cut.panels, cut.settingsSnapshot);
  return { sheets: layout.sheets.length, cost: calculateCost(cut, layout).cost };
}

describe('ideas', () => {
  const odd = job({ ...wardrobe, width: 1230 });

  it('finds the smallest change that saves a sheet', () => {
    const { save } = ideasFor(odd);
    // The back is 2 mm narrower than the opening plus the grooves: 1230 gives 1208, a sheet takes 1200.
    expect(save[0]!.change).toMatchObject({ kind: 'resize', side: 'width', from: 1230, to: 1220 });
    expect(save[0]!.sheets).toBeLessThan(0);
  });

  it.each([['an odd size', odd], ['the sample job', sampleOrder]])('promises exactly what the job then costs: %s', (_, order) => {
    const before = whole(order);
    const { save, grow, add } = ideasFor(order);
    const best = [save[0], grow[0], add[0]].filter((idea) => idea !== undefined);
    expect(best.length).toBeGreaterThan(1);
    for (const idea of best) {
      const after = whole(applyChange(order, idea.change, newRecord));
      expect({ sheets: after.sheets - before.sheets, cost: after.cost - before.cost })
        .toEqual({ sheets: idea.sheets, cost: idea.cost });
    }
    const { change, alone } = add[0]!;
    const empty = emptyOrder('X', sampleSettings, newRecord);
    expect(whole(applyChange(empty, change, newRecord))).toEqual(alone);
  }, 20_000);

  it('takes no more than 30 mm off a depth', () => {
    const depths = planSearches(odd, sampleSettings.sizePresets, newRecord)
      .flatMap((s) => s.changes).flatMap((c) => (c.kind === 'resize' && c.side === 'depth' ? [c.to] : []));
    expect(Math.min(...depths)).toBe(570);
  });

  it('only offers larger sizes that need no more sheets, and leaves the worktop height alone', () => {
    const { grow } = ideasFor(job(kitchen, tvUnit));
    expect(grow.length).toBeGreaterThan(0);
    expect(grow.every((idea) => idea.sheets <= 0)).toBe(true);
    const sides = planSearches(job(kitchen), sampleSettings.sizePresets, newRecord)
      .flatMap((s) => s.changes).flatMap((c) => (c.kind === 'resize' ? [c.side] : []));
    expect(new Set(sides)).toEqual(new Set(['width']));
  });

  it('gives nothing for a job that has no layout', () => {
    expect(ideaFinder(job({ ...wardrobe, height: 2600 }), newRecord)).toBeNull();
    expect(ideaFinder(job({ ...wardrobe, height: 100 }), newRecord)).toBeNull();
  });
});

describe('build check', () => {
  const at = (product: Product, width: number) => checkBuild({ ...product, width }, sampleSettings);

  it('warns about wide doors and long shelves', () => {
    // (1200 - 9) / 2 and (1800 - 9) / 2, rounded down
    expect(at(wardrobe, 1200)).toEqual([]);
    expect(at(wardrobe, 1800)).toEqual([{ kind: 'wideDoor', productId: 'wardrobe', size: 895, most: 650 }]);
    // (2000 - 36 - 18) / 2 = 973, less 1
    expect(at(wardrobe, 2000)).toContainEqual({ kind: 'longShelf', productId: 'wardrobe', size: 972, most: 900 });
  });
  it('allows low doors to be wider, and skips what cannot be made', () => {
    expect(checkBuild(tvUnit, sampleSettings)).toEqual([]);
    expect(checkBuild({ ...wardrobe, width: 1800, height: 100 }, sampleSettings)).toEqual([]);
  });
  it('gives larger sizes the doors they need, and keeps long shelves out of the ideas', () => {
    const changes = planSearches(job(wardrobe), sampleSettings.sizePresets, newRecord)
      .filter((s) => s.goal !== 'save').flatMap((s) => s.changes);
    expect(changes.flatMap((c) => (c.kind === 'resize' && c.side === 'width' ? [c.to] : []))).toEqual([1400, 1350, 1300, 1250]);
    expect(changes.flatMap((c) => (c.kind === 'add' && c.product.type === 'wardrobe' ? [c.product.width] : []))).toEqual([900, 1200, 1500, 1800]);
    const wide = job({ ...wardrobe, options: { ...wardrobe.options, doors: 4 } });
    // 4 doors stay narrow, but a shelf in a bay over 900 mm is left out: (1900 - 54) / 2 - 1 = 922.
    const { changes: wider } = planSearches(saveProduct(wide, { ...wide.products[0]!, width: 1850 } as Product, newRecord), sampleSettings.sizePresets, newRecord)
      .find((s) => s.goal === 'grow')!;
    expect(wider).toEqual([]);
  });
});

describe('site check', () => {
  const noLift = { width: 0, depth: 0, height: 0 };
  const site = (ceiling: number, lift = noLift): Site => ({ ceiling, lift });

  it('needs the diagonal of the side to tilt a cabinet up', () => {
    const order = job({ ...wardrobe, height: 2400 });
    // √(2400² + 600²) = 2473.9, so 2474 + 10
    expect(checkSite(order, site(2484))).toEqual([]);
    expect(checkSite(order, site(2483))).toEqual([{ kind: 'cannotTilt', productId: 'wardrobe', needs: 2484, most: 2390 }]);
    const [problem] = checkSite(order, site(2350));
    // √(2340² - 600²) = 2261.8
    expect(problem).toEqual({ kind: 'tooTall', productId: 'wardrobe', most: 2260 });
    expect(checkSite(job({ ...wardrobe, height: 2260 }), site(2350))).toEqual([]);
  });

  it('turns down a larger size that could not be tilted up', () => {
    const order = job(wardrobe);
    const taller = (to: number) => ({ kind: 'resize', productId: 'wardrobe', side: 'height', from: 2100, to }) as const;
    // √(2300² + 600²) = 2377, plus 10
    expect(changeFitsRoom(taller(2300), order, site(2387))).toBe(true);
    expect(changeFitsRoom(taller(2300), order, site(2386))).toBe(false);
    expect(changeFitsRoom(taller(2300), order, site(0))).toBe(true);
    expect(changeFitsRoom({ kind: 'add', product: wardrobe }, order, site(2150))).toBe(false);
  });

  it('lists parts that do not go in the lift', () => {
    const order = job(wardrobe, kitchen);
    // Floor diagonal 1342 less 50, and 2050 high: the 2100 × 582 sides need to lean.
    const roomy = checkSite(order, site(0, { width: 1200, depth: 600, height: 2100 }));
    expect(roomy.filter((p) => p.productId === 'kitchen')).toEqual([]);
    const small = checkSite(order, site(0, { width: 800, depth: 800, height: 2000 }));
    const names = small.map((p) => p.kind === 'notInLift' && order.panels.find((x) => x.id === p.panelId)!.name);
    expect(names).toContain('Side');
    expect(names).toContain('Back');
    expect(names).not.toContain('Shelf');
  });

  it('checks nothing that was not measured', () => {
    expect(checkSite(job(wardrobe), site(0))).toEqual([]);
    expect(checkSite(job(wardrobe), site(0, { width: 100, depth: 100, height: 0 }))).toEqual([]);
  });

  it('knows when a rectangle can lean into another', () => {
    expect(fitsInside(100, 50, 50, 100)).toBe(true);
    expect(fitsInside(101, 100, 100, 100)).toBe(false);
    // Almost a line, just under and over the diagonal of 141.4
    expect(fitsInside(140, 1, 100, 100)).toBe(true);
    expect(fitsInside(142, 1, 100, 100)).toBe(false);
    // Side 1 at 45°: (length + width) / √2 ≤ 100
    expect(fitsInside(121, 20, 100, 100)).toBe(true);
    expect(fitsInside(122, 20, 100, 100)).toBe(false);
  });
});
