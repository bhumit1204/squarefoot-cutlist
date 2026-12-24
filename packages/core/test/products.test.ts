import { describe, expect, it } from 'vitest';
import {
  buildHardware, buildPanels, doorsForWidth, hingesForDoor, withWidth, type Product,
} from '../src';
import { SAMPLE_IDS, sampleSettings } from '../src/samples';
import { kitchen, panelsByKey, recordFactory, table, tvUnit, wardrobe, withRules } from './helpers';

// The expected sizes are worked out by hand from the formulas, not copied from the output.

describe('wardrobe 1200 × 2100 × 600, 4 shelves', () => {
  it('matches the hand-checked panel list', () => {
    // inner width 1200-36 = 1164, inner height 2100-75-36 = 1989, bay (1164-18)/2 = 573
    // carcass depth 600-18 = 582, usable 582-18-6 = 558, shelf depth 558-20 = 538
    expect(table(wardrobe)).toEqual([
      ['Side', 2, 2100, 582],
      ['Top', 1, 1164, 582],
      ['Bottom', 1, 1164, 582],
      ['Partition', 1, 1989, 558],
      ['Loft shelf', 1, 572, 538], // 573 - 1 clearance
      ['Shelf', 4, 572, 538],
      ['Plinth', 1, 1164, 75],
      ['Back', 1, 2003, 1178], // 1989+16-2, 1164+16-2
      ['Door', 2, 2019, 595], // 2025-6, (1200-9)/2 = 595.5 rounded down
    ]);
  });

  it('needs 4 hinges a door, a handle a door and one rod across the hanging bay', () => {
    expect(buildHardware(wardrobe, sampleSettings)).toEqual([
      { hardwareId: SAMPLE_IDS.hinge, quantity: 8 },
      { hardwareId: SAMPLE_IDS.handle, quantity: 2 },
      { hardwareId: SAMPLE_IDS.rod, quantity: 1, length: 573 },
    ]);
  });

  it('fills the inner width exactly when the bays are uneven', () => {
    // inner 1165, less partition 18 = 1147: bays 573 and 574
    const product = { ...wardrobe, width: 1201 };
    const p = panelsByKey(product);
    expect([p.loftShelf!.length, p.shelf!.length]).toEqual([572, 573]);
    expect(buildHardware(product, sampleSettings)[2]!.length).toBe(573);
  });

  it('leaves out the plinth when its height is 0', () => {
    expect(panelsByKey(wardrobe, withRules({ plinthHeight: 0 })).plinth).toBeUndefined();
  });
});

describe('wardrobe with 3 doors, 1800 × 2100 × 600', () => {
  const product = { ...wardrobe, width: 1800, options: { ...wardrobe.options, doors: 3 as const } };

  it('matches the hand-checked panel list, with two hanging bays', () => {
    // inner width 1764, less 2 partitions 1728, bays 576
    expect(table(product)).toEqual([
      ['Side', 2, 2100, 582],
      ['Top', 1, 1764, 582],
      ['Bottom', 1, 1764, 582],
      ['Partition', 2, 1989, 558],
      ['Loft shelf', 2, 575, 538],
      ['Shelf', 4, 575, 538],
      ['Plinth', 1, 1764, 75],
      ['Back', 1, 2003, 1778],
      ['Door', 3, 2019, 596], // (1800-12)/3
    ]);
  });
  it('has 2 rods in each unit', () => {
    expect(buildHardware({ ...product, quantity: 2 }, sampleSettings)).toEqual([
      { hardwareId: SAMPLE_IDS.hinge, quantity: 24 },
      { hardwareId: SAMPLE_IDS.handle, quantity: 6 },
      { hardwareId: SAMPLE_IDS.rod, quantity: 4, length: 576 },
    ]);
  });
  it('gives the shelf bay the extra mm', () => {
    // 1802 - 36 - 36 = 1730: bays 576, 576 and 578
    const p = panelsByKey({ ...product, width: 1802 });
    expect([p.loftShelf!.length, p.shelf!.length]).toEqual([575, 577]);
  });
});

describe('wardrobe with 4 doors', () => {
  it('has the carcass of one with 2, and narrower doors', () => {
    const wide = { ...wardrobe, width: 2400 };
    const four = { ...wide, options: { ...wardrobe.options, doors: 4 as const } };
    expect(table(four).slice(0, -1)).toEqual(table(wide).slice(0, -1));
    expect(table(four).at(-1)).toEqual(['Door', 4, 2019, 596]); // (2400-15)/4 = 596.25
    expect(buildHardware(four, sampleSettings)[0]!.quantity).toBe(16);
  });
});

describe('doors for a width', () => {
  it('are no wider than 650', () => {
    expect([900, 1300, 1301, 1950, 1951, 3000].map(doorsForWidth)).toEqual([2, 2, 3, 3, 4, 4]);
  });
  it('follow the width until another number is chosen', () => {
    const wide = withWidth(wardrobe, 1800);
    expect(wide.options.doors).toBe(3);
    expect(withWidth(wide, 1200).options.doors).toBe(2);
    const chosen = { ...wide, options: { ...wide.options, doors: 4 as const } };
    expect(withWidth(chosen, 1500).options.doors).toBe(4);
    expect(withWidth(kitchen, 900)).toEqual({ ...kitchen, width: 900 });
  });
});

describe('kitchen base 600 × 720 × 580, 2 doors, 1 shelf', () => {
  it('matches the hand-checked panel list', () => {
    // inner width 564, carcass depth 562, usable 562-24 = 538, shelf depth 518
    expect(table(kitchen)).toEqual([
      ['Side', 2, 720, 562],
      ['Bottom', 1, 564, 562],
      ['Top rail (front)', 1, 564, 100],
      ['Top rail (rear)', 1, 564, 100],
      ['Shelf', 1, 563, 518],
      ['Back', 1, 708, 578], // 720-18+8-2, 564+16-2
      ['Door', 2, 714, 295], // 720-6, (600-9)/2 = 295.5 rounded down
    ]);
  });

  it('makes one wide door', () => {
    const door = panelsByKey({ ...kitchen, options: { doors: 1, shelves: 1 } }).door!;
    expect([door.quantity, door.length, door.width]).toEqual([1, 714, 594]);
  });

  it('has hinges and handles but no rod', () => {
    expect(buildHardware(kitchen, sampleSettings)).toEqual([
      { hardwareId: SAMPLE_IDS.hinge, quantity: 4 },
      { hardwareId: SAMPLE_IDS.handle, quantity: 2 },
    ]);
  });
});

describe('TV unit 1800 × 450 × 400, 1 open shelf', () => {
  it('matches the hand-checked panel list', () => {
    // inner width 1764, bay (1764-36)/3 = 576, below top 432, inner height 414
    // carcass depth 382, usable 358, shelf depth 338
    expect(table(tvUnit)).toEqual([
      ['Top', 1, 1800, 400],
      ['Side', 2, 432, 382],
      ['Bottom', 1, 1764, 382],
      ['Partition', 2, 414, 358],
      ['Open shelf', 1, 575, 338],
      ['Back', 1, 1778, 428], // 1764+16-2, 414+16-2
      ['Door', 2, 426, 606], // 432-6, 576+36-6
    ]);
  });

  it('gives the open bay the spare mm', () => {
    // 1802: bay space 1730 = 576 + 578 + 576
    const p = panelsByKey({ ...tvUnit, width: 1802 });
    expect([p.openShelf!.length, p.door!.width]).toEqual([577, 606]);
  });
});

describe('back panel methods', () => {
  const back = (product: Product, backMethod: 'overlay' | 'inset') => {
    const p = panelsByKey(product, withRules({ backMethod })).back!;
    return [p.length, p.width];
  };

  it('overlay covers the outside, less the clearance', () => {
    expect(back(wardrobe, 'overlay')).toEqual([2023, 1198]);
    expect(back(kitchen, 'overlay')).toEqual([718, 598]);
    expect(back(tvUnit, 'overlay')).toEqual([1798, 448]);
  });

  it('inset fits inside, less the clearance', () => {
    expect(back(wardrobe, 'inset')).toEqual([1987, 1162]);
    expect(back(kitchen, 'inset')).toEqual([700, 562]);
    expect(back(tvUnit, 'inset')).toEqual([1762, 412]);
  });

  it('changes the carcass and shelf depths', () => {
    const overlay = panelsByKey(tvUnit, withRules({ backMethod: 'overlay' }));
    expect([overlay.top!.width, overlay.side!.width, overlay.partition!.width, overlay.openShelf!.width])
      .toEqual([394, 376, 376, 356]);
    const inset = panelsByKey(tvUnit, withRules({ backMethod: 'inset' }));
    expect([inset.top!.width, inset.side!.width, inset.partition!.width, inset.openShelf!.width])
      .toEqual([400, 382, 376, 356]);
  });
});

describe('shelf clearance', () => {
  it('comes off every shelf and nothing else', () => {
    for (const product of [wardrobe, kitchen, tvUnit]) {
      const tight = table(product, withRules({ shelfClearance: 0 }));
      const loose = table(product, withRules({ shelfClearance: 3 }));
      tight.forEach(([name, qty, length, width], i) => {
        const isShelf = /shelf/i.test(name);
        expect(loose[i]).toEqual([name, qty, isShelf ? length - 3 : length, width]);
      });
    }
  });
});

describe('grain', () => {
  it('is vertical on tall doors and horizontal on TV unit doors', () => {
    expect(panelsByKey(wardrobe).door!.grain).toBe('length');
    expect(panelsByKey(kitchen).door!.grain).toBe('length');
    expect(panelsByKey(tvUnit).door!.grain).toBe('width');
  });

  it('can be changed for one part, and the choice survives a size change', () => {
    const edited = { ...tvUnit, width: 2000, panelEdits: { door: { grain: 'length' }, side: { grain: 'none' } } } satisfies Product;
    const p = panelsByKey(edited);
    expect([p.door!.grain, p.side!.grain, p.top!.grain]).toEqual(['length', 'none', 'length']);
  });

  it('lets only shelves turn, and only while the rule is on', () => {
    for (const product of [wardrobe, kitchen, tvUnit]) {
      const panels = buildPanels(product, sampleSettings, recordFactory())
        .filter((p) => p.materialId === SAMPLE_IDS.ply18);
      for (const p of panels) expect(p.grain).toBe(/shelf/i.test(p.name) ? 'none' : 'length');

      const fixed = panelsByKey(product, withRules({ shelvesCanTurn: false }));
      expect((fixed.shelf ?? fixed.openShelf)!.grain).toBe('length');
    }
    // A choice made for one part wins over the rule.
    const edited = { ...wardrobe, panelEdits: { shelf: { grain: 'length' } } } satisfies Product;
    expect(panelsByKey(edited).shelf!.grain).toBe('length');
  });

  it('is always none on a material without grain', () => {
    const p = panelsByKey({
      ...tvUnit, shutterMaterialId: SAMPLE_IDS.mdf18, panelEdits: { door: { grain: 'width' } },
    });
    expect([p.door!.grain, p.back!.grain]).toEqual(['none', 'none']);
  });
});

describe('hinge rule', () => {
  it.each([[900, 2], [901, 3], [1600, 3], [1601, 4], [2100, 4], [2101, 5]])(
    '%i mm door needs %i hinges',
    (height, count) => expect(hingesForDoor(height, sampleSettings.rules)).toBe(count),
  );
});

describe('panel records', () => {
  it('multiplies panels and hardware by the product quantity', () => {
    const three = { ...wardrobe, quantity: 3 };
    expect(panelsByKey(three).shelf!.quantity).toBe(12);
    expect(buildHardware(three, sampleSettings).map((h) => h.quantity)).toEqual([24, 6, 3]);
  });

  it('gives each panel its own id, its product and its material thickness', () => {
    const panels = buildPanels(wardrobe, sampleSettings, recordFactory());
    expect(new Set(panels.map((p) => p.id)).size).toBe(panels.length);
    expect(panels.every((p) => p.productId === 'wardrobe')).toBe(true);
    expect(panels.find((p) => p.partKey === 'back')!.thickness).toBe(6);
  });

  it('leaves out shelves when there are none', () => {
    expect(panelsByKey({ ...tvUnit, options: { openShelves: 0 } }).openShelf).toBeUndefined();
  });
});

describe('invalid input', () => {
  it('rejects fractions, zero quantity and products too small to build', () => {
    const build = (product: Product) => () => buildPanels(product, sampleSettings, recordFactory());
    expect(build({ ...wardrobe, width: 1200.5 })).toThrow('width must be a whole number');
    expect(build({ ...wardrobe, quantity: 0 })).toThrow('quantity must be a whole number');
    expect(build({ ...kitchen, depth: 60 })).toThrow('too small');
    expect(build({ ...kitchen, carcassMaterialId: 'gone' })).toThrow('Material not found');
  });
});
