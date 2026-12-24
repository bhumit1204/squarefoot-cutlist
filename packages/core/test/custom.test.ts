import { describe, expect, it } from 'vitest';
import {
  addDivider, addFront, buildHardware, clearSection, frontTarget, moveDivider, productModel, productProblem, removeDivider, resizeSection, sectionOpenings, setDrawers, setFront, setRod, spaceEvenly, toCustom, type CustomProduct, type Product, type Section,
} from '../src';
import { SAMPLE_IDS, sampleSettings } from '../src/samples';
import { box, kitchen, recordFactory, table, tvUnit, wardrobe, withRules, withSections } from './helpers';

// Worked out by hand. The box is 900 × 2100 × 580 without a plinth, so the inside is 864 × 2064.

const row = (id: string, size: number, more: Partial<Section> = {}): Section => ({ id, size, ...more });
const sizes = (product: CustomProduct, side: 'width' | 'height', ...ids: string[]) =>
  ids.map((id) => sectionOpenings(product, sampleSettings)!.get(id)![side]);

describe('custom product', () => {
  it('starts as an open box that uses the full depth', () => {
    // No shutters: carcass 580 deep
    expect(table(box)).toEqual([
      ['Side', 2, 2100, 580], ['Top', 1, 864, 580], ['Bottom', 1, 864, 580], ['Back', 1, 2078, 878],
    ]);
    expect(buildHardware(box, sampleSettings)).toEqual([]);
  });

  it('works out shelves, a partition and a door over one bay', () => {
    const product = withSections({ split: { into: 'columns', sections: [
      row('left', 400, { front: { kind: 'hinged', doors: 1 }, split: { into: 'rows', sections: [row('a', 1), row('b', 1)] } }),
      row('right', 446, { rod: true }),
    ] } });
    // Carcass 580-18 = 562, usable 562-24 = 538, shelves 518. Space 864-18 = 846, as 400 + 446
    expect(table(product)).toEqual([
      ['Side', 2, 2100, 562], ['Top', 1, 864, 562], ['Bottom', 1, 864, 562],
      ['Partition', 1, 2064, 538], ['Shelf', 1, 399, 518], ['Back', 1, 2078, 878],
      // Covers side and partition: 400 + 18 + 18 - 2 × 3. Height 2100 - 6
      ['Door', 1, 2094, 430],
    ]);
    expect(buildHardware(product, sampleSettings)).toEqual([
      { hardwareId: SAMPLE_IDS.hinge, quantity: 4 }, { hardwareId: SAMPLE_IDS.handle, quantity: 1 },
      { hardwareId: SAMPLE_IDS.rod, quantity: 1, length: 446 },
    ]);
  });

  it('shares the board between two fronts', () => {
    const door = { front: { kind: 'hinged', doors: 1 } } as const;
    const product = withSections({ split: { into: 'columns', sections: [row('a', 1, door), row('b', 1, door)] } });
    // Bays 423. Each door 18 + 423 + 9 - 3 - 1.5 = 445.5, as (900 - 9) / 2
    expect(table(product).at(-1)).toEqual(['Door', 2, 2094, 445]);
  });

  it('works out drawers in an opening', () => {
    const product = withSections({ drawers: 3 });
    // Fronts (2094 - 6) / 3 = 696 high, 894 wide. Usable 538, less 10 = 528, so 500 channels.
    // Box 864 - 26 = 838 wide, 2064 / 3 - 40 = 648 high, ends 838 - 36 = 802
    // Bottom 802 + 12 - 2 = 812 by 500 - 36 + 10 = 474
    expect(table(product).slice(-4)).toEqual([
      ['Drawer front', 3, 696, 894], ['Drawer side', 6, 500, 648], ['Drawer end', 6, 802, 648], ['Drawer bottom', 3, 812, 474],
    ]);
    expect(buildHardware({ ...product, quantity: 2 }, sampleSettings)).toEqual([
      { hardwareId: SAMPLE_IDS.handle, quantity: 6 }, { hardwareId: SAMPLE_IDS.channel, quantity: 6 },
    ]);
  });

  it('puts the front of a drawer behind a door inside the carcass', () => {
    const product = withSections({ drawers: 2, front: { kind: 'hinged', doors: 2 } });
    // Front 864 - 6 wide, (2064 - 9) / 2 = 1027.5 high. Usable 538 - 18 - 10 = 510, so still 500
    expect(table(product).slice(-4, -1)).toEqual([
      ['Drawer front', 2, 1027, 858], ['Drawer side', 4, 500, 992], ['Drawer end', 4, 802, 992],
    ]);
  });

  it('works out sliding doors, with shallower shelves behind them', () => {
    const product = withSections({
      front: { kind: 'sliding', doors: 2 }, split: { into: 'rows', sections: [row('a', 1), row('b', 1)] },
    });
    // They run inside, so the carcass is 580 deep. Usable 556, less 80 = 476, shelf 456
    expect(table(product)).toEqual([
      ['Side', 2, 2100, 580], ['Top', 1, 864, 580], ['Bottom', 1, 864, 580], ['Shelf', 1, 863, 456], ['Back', 1, 2078, 878],
      ['Sliding door', 2, 2024, 447], // 2064 - 40, (864 + 30) / 2
    ]);
    expect(buildHardware(product, sampleSettings)).toEqual([
      { hardwareId: SAMPLE_IDS.handle, quantity: 2 }, { hardwareId: SAMPLE_IDS.sliding, quantity: 2 },
    ]);
  });

  it('puts pieces of one size on one line, and gives others their own', () => {
    const product = withSections({ split: { into: 'rows', sections: [row('a', 1), row('b', 1), row('c', 1)] } });
    expect(table(product).filter(([name]) => name === 'Shelf')).toEqual([['Shelf', 2, 863, 536]]);
  });

  it('says what does not fit', () => {
    expect(productProblem({ ...withSections({ drawers: 60 }) }, sampleSettings)).toMatch(/no room for a drawer box/);
    expect(productProblem(withSections({ rod: true }, { rodId: '' }), sampleSettings)).toBe('Custom unit: choose a hanging rod');
    expect(productProblem(withSections({}, { rodId: '' }), sampleSettings)).toBeNull();
  });
});

describe('a ready-made product as a custom one', () => {
  const custom = (product: Exclude<Product, CustomProduct>) => toCustom(product, sampleSettings, recordFactory());

  it('has the same cut list for a wardrobe', () => {
    // Shelves share a line, as custom products group them by size. 572 long and 538 deep.
    const expected = table(wardrobe).filter(([name]) => name !== 'Loft shelf').map(([name, n, ...size]) => [name, name === 'Shelf' ? n + 1 : n, ...size]);
    expect(table(custom(wardrobe))).toEqual(expected);
    expect(buildHardware(custom(wardrobe), sampleSettings)).toEqual(buildHardware(wardrobe, sampleSettings));
  });
  it('has the same cut list for 4 doors', () => {
    const four = { ...wardrobe, width: 2400, options: { ...wardrobe.options, doors: 4 as const } };
    expect(table(custom(four)).at(-1)).toEqual(['Door', 4, 2019, 596]);
  });
  it('has the same cut list for a kitchen base', () => {
    const byName = (list: ReturnType<typeof table>) => Object.fromEntries(list.map(([name, ...rest]) => [name, rest]));
    expect(byName(table(custom(kitchen)))).toEqual(byName(table(kitchen)));
  });
  it('has the same boards for a TV unit', () => {
    const byName = (list: ReturnType<typeof table>) =>
      Object.fromEntries(list.map(([name, n, a, b]) => [name.replace('Open shelf', 'Shelf'), [n, Math.max(a, b), Math.min(a, b)]]));
    expect(byName(table(custom(tvUnit)))).toEqual(byName(table(tvUnit)));
  });
  it('keeps the changes to parts that both have', () => {
    const edited = { ...wardrobe, panelEdits: { side: { materialId: SAMPLE_IDS.mdf18 }, loftShelf: { quantity: 2 } } };
    expect(custom(edited).panelEdits).toEqual({ side: { materialId: SAMPLE_IDS.mdf18 } });
  });
});

describe('editing a custom product', () => {
  const put = (into: 'columns' | 'rows', at: number, id = 'root', product: CustomProduct = box) =>
    addDivider(product, sampleSettings, id, into, at, recordFactory());

  it('puts a shelf where it is dropped', () => {
    const { split } = put('rows', 509).options.root;
    // The middle of the shelf at 509: 500 above it, 2064 - 18 - 500 below
    expect(split!.sections.map((s) => s.size)).toEqual([500, 1546]);
  });
  it('keeps shelves in one stack, and leaves room at the ends', () => {
    let product = put('rows', 509);
    product = addDivider(product, sampleSettings, product.options.root.split!.sections[1]!.id, 'rows', 9999, () => ({ id: 'new', createdAt: '', updatedAt: '' }));
    expect(product.options.root.split!.sections.map((s) => s.size)).toEqual([500, 1478, 50]);
  });
  it('leaves the rod in the larger half, and drawers below', () => {
    const rod = put('rows', 300, 'root', withSections({ rod: true })).options.root.split!.sections;
    expect(rod.map((s) => s.rod)).toEqual([undefined, true]);
    const drawers = put('rows', 1900, 'root', withSections({ drawers: 2 })).options.root.split!.sections;
    expect(drawers.map((s) => s.drawers)).toEqual([undefined, 2]);
  });
  it('does nothing where there is no room', () => {
    const low = { ...box, height: 150 }; // 114 inside
    expect(put('rows', 50, 'root', low)).toBe(low);
  });

  const three = withSections({ split: { into: 'rows', sections: [row('a', 1), row('b', 1), row('c', 1)] } });
  it('moves a shelf without moving the others', () => {
    // 2064 - 36 = 2028, so 676 each. Shelf 1 to 400: 391 above it, 961 below
    expect(sizes(moveDivider(three, sampleSettings, 'root', 0, 400), 'height', 'a', 'b', 'c')).toEqual([391, 961, 676]);
  });
  it('gives a section an exact size', () => {
    expect(sizes(resizeSection(three, sampleSettings, 'a', 300), 'height', 'a', 'b', 'c')).toEqual([300, 1052, 676]);
    expect(sizes(resizeSection(three, sampleSettings, 'c', 300), 'height', 'a', 'b', 'c')).toEqual([676, 1052, 300]);
  });
  it('spaces shelves evenly, and keeps them in proportion when the height changes', () => {
    const moved = moveDivider(three, sampleSettings, 'root', 0, 400);
    expect(sizes(spaceEvenly(moved, 'root'), 'height', 'a', 'b', 'c')).toEqual([676, 676, 676]);
    expect(sizes({ ...moved, height: 4128 }, 'height', 'a', 'b', 'c')).toEqual([782, 1922, 1352]);
  });
  it('takes a shelf out, and the split with the last one', () => {
    const two = removeDivider(three, sampleSettings, 'root', 1);
    expect(sizes(two, 'height', 'a', 'b')).toEqual([676, 1370]); // 676 + 18 + 676
    expect(removeDivider(setRod(two, 'b', true), sampleSettings, 'root', 0).options.root).toEqual({ id: 'root', size: 1, rod: true });
  });

  it('puts a hinged door over the whole bay, and sliding doors over everything', () => {
    const bays = withSections({ split: { into: 'columns', sections: [
      row('left', 1, { split: { into: 'rows', sections: [row('a', 1), row('b', 1)] } }), row('right', 1),
    ] } });
    expect(frontTarget(bays, 'a', 'hinged')).toEqual({ id: 'left' });
    expect(frontTarget(bays, 'a', 'sliding')).toEqual({ id: 'root' });
    const done = addFront(bays, sampleSettings, 'a', 'hinged', recordFactory());
    expect(done.sectionId).toBe('left');
    expect(done.product.options.root.split!.sections[0]!.front).toEqual({ kind: 'hinged', doors: 1 });
    // A second one takes its place
    expect(frontTarget(done.product, 'b', 'sliding')).toEqual({ id: 'left' });
  });
  it('covers only the shelves above drawers', () => {
    const product = setDrawers(three, sampleSettings, 'c');
    expect(product.options.root.split!.sections[2]!.drawers).toBe(3); // 676 / 200
    expect(frontTarget(product, 'b', 'hinged')).toEqual({ id: 'root', from: 0, to: 1 });
    const { product: done, sectionId } = addFront(product, sampleSettings, 'b', 'hinged', recordFactory());
    // 676 + 18 + 676 = 1370 over a width of 864, so a pair. 18 + 1370 + 9 - 4.5 = 1392.5 high
    expect(sizes(done, 'height', sectionId, 'c')).toEqual([1370, 676]);
    expect(table(done).find(([name]) => name === 'Door')).toEqual(['Door', 2, 1392, 445]);
  });
  it('removes doors inside a section that gets doors, and all of them when it is opened', () => {
    const inner = setFront(three, 'a', { kind: 'hinged', doors: 1 });
    const outer = setFront(inner, 'root', { kind: 'hinged', doors: 2 });
    expect(outer.options.root.split!.sections[0]!.front).toBeUndefined();
    expect(clearSection(outer, 'b').options.root.front).toBeUndefined();
  });
});

describe('where the parts are', () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const everything = withSections({ split: { into: 'columns', sections: [
    row('l', 3, { front: { kind: 'hinged', doors: 2 }, split: { into: 'rows', sections: [row('a', 1, { rod: true }), row('b', 1, { drawers: 2 })] } }),
    row('m', 3, { drawers: 4 }),
    row('r', 3, { front: { kind: 'sliding', doors: 3 }, split: { into: 'rows', sections: [row('c', 1), row('d', 1)] } }),
  ] } });
  const products: [string, Product][] = [
    ['wardrobe', wardrobe],
    ['3-door wardrobe', { ...wardrobe, width: 1800, options: { ...wardrobe.options, doors: 3, shelvesOn: 'middle' } }],
    ['kitchen base', kitchen], ['TV unit', tvUnit],
    ['custom', { ...everything, width: 3000 }],
    ['custom with a top over the sides', { ...everything, width: 3000, options: { ...everything.options, top: 'over', plinth: true } }],
    ['custom with rails', { ...everything, width: 3000, options: { ...everything.options, top: 'rails' } }],
  ];
  const finish = { carcass: { outer: SAMPLE_IDS.oakLaminate, inner: SAMPLE_IDS.oakLaminate }, shutter: { outer: SAMPLE_IDS.oakLaminate } };

  for (const backMethod of ['groove', 'overlay', 'inset'] as const) {
    const settings = withRules({ backMethod });
    for (const [name, plain] of products) {
      it.each([['', plain], [' with sunmica', { ...plain, finish }]])(`match the cut list for a ${name}%s, back: ${backMethod}`, (_, product) => {
        const { pieces } = productModel(product, settings);
        const thickness = { carcass: product.finish ? 20 : 18, back: 6, shutter: product.finish ? 19 : 18 };
        const rows = new Map(table(product, settings).map((r) => [`${r[0]} ${r[2]} ${r[3]}`, r[1]]));
        for (const { name: part, board, place: p } of pieces) {
          // Each block has the size of a line in the cut list, and the thickness of its board.
          const sorted = [p.width, p.height, p.depth].sort((a, b) => a - b);
          const row = [...rows.keys()].find((key) => {
            const [a, b] = key.split(' ').slice(-2).map(Number);
            const want = [thickness[board], a!, b!].sort((x, y) => x - y);
            return key.startsWith(`${part} `) && want.every((size, i) => near(size, sorted[i]!));
          });
          expect(row, `${part} ${sorted.join(' × ')}`).toBeDefined();
          rows.set(row!, rows.get(row!)! - 1);
          // Nothing sticks out.
          expect(Math.min(p.x, p.y, p.z)).toBeGreaterThanOrEqual(-1e-6);
          expect(p.x + p.width).toBeLessThanOrEqual(product.width + 1e-6);
          expect(p.y + p.height).toBeLessThanOrEqual(product.height + 1e-6);
          expect(p.z + p.depth).toBeLessThanOrEqual(product.depth + 1e-6);
        }
        expect([...rows.values()].every((left) => left === 0)).toBe(true);

        // Boards touch, but only those in a groove go into another one.
        const solid = pieces.filter((p) => p.board !== 'back');
        const overlap = (a: number, aSize: number, b: number, bSize: number) => Math.min(a + aSize, b + bSize) - Math.max(a, b);
        solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => {
          const [p, q] = [a.place, b.place];
          const least = Math.min(
            overlap(p.x, p.width, q.x, q.width), overlap(p.y, p.height, q.y, q.height), overlap(p.z, p.depth, q.z, q.depth),
          );
          expect(least, `${a.name} and ${b.name}`).toBeLessThanOrEqual(1e-6);
        }));
      });
    }
  }
});
