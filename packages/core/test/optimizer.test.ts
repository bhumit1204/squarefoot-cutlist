import { describe, expect, it } from 'vitest';
import {
  buildPanels, cutSize, fittingOffcuts, optimize, sheetUsage, type GrainDirection, type OptimizeResult, type Panel, type Settings, type SheetRect,
} from '../src';
import { SAMPLE_IDS, sampleSettings } from '../src/samples';
import { kitchen, recordFactory, tvUnit, wardrobe, withRules } from './helpers';

const newRecord = recordFactory();

/** A panel without edge band, so its cut size is its finished size. */
function panel(length: number, width: number, quantity = 1, grain: GrainDirection = 'length', materialId: string = SAMPLE_IDS.ply18): Panel {
  return {
    ...newRecord(), productId: null, partKey: null, name: `${length}x${width}`,
    length, width, thickness: 18, materialId, quantity, grain, edges: {}, source: 'manual',
  };
}

/**
 * Checks, without using the optimizer's own code, that a panel saw can separate the
 * pieces: some straight cut, one blade wide, crosses the whole area without touching a
 * piece, and the same holds for both halves. This also rules out overlaps and tight gaps.
 */
function canBeSawn(rects: SheetRect[], kerf: number): boolean {
  if (rects.length <= 1) return true;
  const axes = [
    { start: (r: SheetRect) => r.x, end: (r: SheetRect) => r.x + r.length },
    { start: (r: SheetRect) => r.y, end: (r: SheetRect) => r.y + r.width },
  ];
  for (const { start, end } of axes) {
    for (const cut of new Set(rects.map(end))) {
      const before = rects.filter((r) => end(r) <= cut);
      const after = rects.filter((r) => start(r) >= cut + kerf);
      if (after.length > 0 && before.length + after.length === rects.length) {
        return canBeSawn(before, kerf) && canBeSawn(after, kerf);
      }
    }
  }
  return false;
}

/** Everything that must hold for any layout. */
function expectValid(panels: Panel[], settings: Settings, result: OptimizeResult) {
  const { kerf, edgeTrim } = settings.rules;
  for (const sheet of result.sheets) {
    const material = settings.materials.find((m) => m.id === sheet.materialId)!;
    const rects = [...sheet.placements, ...sheet.offcuts];
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(edgeTrim);
      expect(r.y).toBeGreaterThanOrEqual(edgeTrim);
      expect(r.x + r.length).toBeLessThanOrEqual(material.sheetLength - edgeTrim);
      expect(r.y + r.width).toBeLessThanOrEqual(material.sheetWidth - edgeTrim);
    }
    expect(canBeSawn(rects, kerf)).toBe(true);

    for (const placed of sheet.placements) {
      const source = panels.find((p) => p.id === placed.panelId)!;
      const cut = cutSize(source, settings.edgeBands, settings.rules);
      expect(source.materialId).toBe(sheet.materialId);
      expect([placed.length, placed.width]).toEqual(
        placed.rotated ? [cut.width, cut.length] : [cut.length, cut.width],
      );
      if (material.hasGrain && source.grain !== 'none') {
        expect(placed.rotated).toBe(source.grain === 'width');
      }
    }
  }
  for (const p of panels) {
    const placed = result.sheets.flatMap((s) => s.placements).filter((x) => x.panelId === p.id).length;
    const unplaced = result.unplaced.find((u) => u.panelId === p.id)?.quantity ?? 0;
    expect(placed + unplaced).toBe(p.quantity);
  }
}

describe('the sawing check used by these tests', () => {
  it('rejects a pinwheel, overlaps and gaps thinner than the blade', () => {
    const r = (x: number, y: number, length: number, width: number) => ({ x, y, length, width });
    expect(canBeSawn([r(0, 0, 2, 1), r(2, 0, 1, 2), r(1, 2, 2, 1), r(0, 1, 1, 2)], 0)).toBe(false);
    expect(canBeSawn([r(0, 0, 10, 10), r(5, 5, 10, 10)], 0)).toBe(false);
    expect(canBeSawn([r(0, 0, 10, 10), r(13, 0, 10, 10)], 4)).toBe(false);
    expect(canBeSawn([r(0, 0, 10, 10), r(14, 0, 10, 10)], 4)).toBe(true);
  });
});

describe('hand-checked layouts', () => {
  it('fits 4 pieces exactly, allowing for trim and kerf', () => {
    // Usable 2420 × 1200. 1208 + 4 + 1208 = 2420 and 598 + 4 + 598 = 1200.
    const panels = [panel(1208, 598, 4)];
    const result = optimize(panels, sampleSettings);
    expectValid(panels, sampleSettings, result);
    expect(result.sheets).toHaveLength(1);
    // 4 × 1208 × 598 = 2,889,536 of 2440 × 1220 = 2,976,800
    expect(result.perMaterial).toEqual([
      { materialId: SAMPLE_IDS.ply18, sheets: 1, utilisation: 9707, wastage: 293, usableOffcuts: 0 },
    ]);
  });

  it('needs a sheet for each piece if the blade is 1 mm wider', () => {
    // Now two pieces need 2421 lengthwise or 1201 across, so no two share a sheet.
    expect(optimize([panel(1208, 598, 4)], withRules({ kerf: 5 })).sheets).toHaveLength(4);
  });

  it('reports the offcut beside a single piece', () => {
    // A full-width piece 1000 long leaves 2420 - 1000 - 4 = 1416.
    const result = optimize([panel(1000, 1200)], sampleSettings);
    expect(result.sheets[0]!.offcuts).toEqual([{ x: 1014, y: 10, length: 1416, width: 1200 }]);
    // 1416 × 1200 = 1,699,200 of 2,976,800
    expect(result.perMaterial[0]!.usableOffcuts).toBe(5708);
  });

  it('leaves out offcuts below the smallest usable size', () => {
    // Leaves 2420 - 2200 - 4 = 216 mm.
    expect(optimize([panel(2200, 1200)], sampleSettings).sheets[0]!.offcuts).toEqual([]);
  });
});

describe('grain', () => {
  it('turns a panel only when it has no grain', () => {
    // 600 × 2000 fits only when turned.
    const free = optimize([panel(600, 2000, 1, 'none')], sampleSettings);
    expect(free.sheets[0]!.placements[0]).toMatchObject({ length: 2000, width: 600, rotated: true });

    const fixed = optimize([panel(600, 2000, 1, 'length')], sampleSettings);
    expect(fixed.sheets).toEqual([]);
    expect(fixed.unplaced[0]!.reason).toContain('Fits only across the grain');
  });

  it('turns a panel whose grain runs along its width', () => {
    const result = optimize([panel(426, 606, 1, 'width')], sampleSettings);
    expect(result.sheets[0]!.placements[0]).toMatchObject({ length: 606, width: 426, rotated: true });
  });

  it('ignores panel grain on a material without grain', () => {
    const result = optimize([panel(600, 2000, 1, 'length', SAMPLE_IDS.mdf18)], sampleSettings);
    expect(result.unplaced).toEqual([]);
  });
});

describe('panels that do not fit', () => {
  it('lists them with the quantity and reason, and still places the rest', () => {
    const big = panel(2500, 600, 3);
    const small = panel(500, 500);
    const result = optimize([big, small], sampleSettings);
    expect(result.unplaced).toEqual([{
      panelId: big.id, quantity: 3,
      reason: 'Too big: needs 2500 × 600 mm, but the usable sheet is 2420 × 1200 mm',
    }]);
    expect(result.sheets[0]!.placements.map((p) => p.panelId)).toEqual([small.id]);
  });
});

describe('whole jobs', () => {
  const job = [wardrobe, kitchen, tvUnit].flatMap((p) => buildPanels(p, sampleSettings, newRecord));

  it('lays out the three sample products, each material on its own sheets', () => {
    const result = optimize(job, sampleSettings);
    expectValid(job, sampleSettings, result);
    expect(result.unplaced).toEqual([]);
    expect(result.perMaterial.map((m) => m.materialId).sort()).toEqual(
      [SAMPLE_IDS.ply18, SAMPLE_IDS.backPly6, SAMPLE_IDS.laminatePly18].sort(),
    );
  });

  it('needs 4 sheets of 18 mm ply if shelves may turn, and 5 with one shelf on the last if not', () => {
    const layOut = (settings: Settings) => {
      const panels = [wardrobe, kitchen, tvUnit]
        .flatMap((p) => buildPanels(p, settings, newRecord))
        .filter((p) => p.materialId === SAMPLE_IDS.ply18);
      const result = optimize(panels, settings);
      expectValid(panels, settings, result);
      return result.sheets;
    };
    expect(layOut(sampleSettings)).toHaveLength(4);

    // An exact solver showed that 4 sheets can't hold them if all follow the grain.
    const fixed = layOut(withRules({ shelvesCanTurn: false }));
    expect(fixed).toHaveLength(5);
    expect(fixed[4]!.placements).toHaveLength(1);
  });

  it('empties the last sheet into the others where the first attempts need one more', () => {
    const jobs: { sizes: [number, number, number][]; sheets: number }[] = [
      { sizes: [[400, 800, 1], [900, 700, 1], [1800, 300, 2], [1000, 500, 4]], sheets: 2 },
      { sizes: [[600, 800, 4], [900, 600, 4], [1500, 500, 2], [1300, 1000, 2]], sheets: 4 },
    ];
    for (const { sizes, sheets } of jobs) {
      const panels = sizes.map(([length, width, quantity]) => panel(length, width, quantity));
      const result = optimize(panels, sampleSettings);
      expectValid(panels, sampleSettings, result);
      expect(result.sheets).toHaveLength(sheets);
    }
  });

  it('adds up the use of all materials', () => {
    const result = optimize(job, sampleSettings);
    const all = sheetUsage(result.sheets, sampleSettings.materials);
    // All sheets are the same size, so this is the average weighted by sheets: 4, 2 and 2.
    const [ply, back, laminate] = result.perMaterial.map((m) => m.utilisation);
    expect(all.sheets).toBe(8);
    expect(Math.abs(all.utilisation - (4 * ply! + 2 * back! + 2 * laminate!) / 8)).toBeLessThan(1);
    expect(all.utilisation + all.wastage).toBe(10_000);
    expect(sheetUsage([], sampleSettings.materials)).toEqual({ sheets: 0, utilisation: 0, wastage: 0, usableOffcuts: 0 });
  });

  it('gives the same result every time', () => {
    expect(optimize(job, sampleSettings)).toEqual(optimize(job, sampleSettings));
  });

  it('returns nothing for an empty job', () => {
    expect(optimize([], sampleSettings)).toEqual({ sheets: [], perMaterial: [], unplaced: [] });
  });

  it('gives valid layouts for 60 random jobs with different blades and trims', () => {
    let seed = 7;
    const random = (min: number, max: number) => {
      seed = (seed * 16807) % 2147483647;
      return min + (seed % (max - min + 1));
    };
    const grains: GrainDirection[] = ['length', 'width', 'none'];
    for (let i = 0; i < 60; i++) {
      const settings = withRules({ kerf: random(0, 6), edgeTrim: random(0, 15) });
      const panels = Array.from({ length: random(1, 12) }, () =>
        panel(random(50, 2450), random(50, 1230), random(1, 4), grains[random(0, 2)],
          random(0, 1) ? SAMPLE_IDS.ply18 : SAMPLE_IDS.mdf18));
      expectValid(panels, settings, optimize(panels, settings));
    }
  });
});

describe('leftovers from stock', () => {
  const offcut = (length: number, width: number, materialId: string = SAMPLE_IDS.ply18, id = `${length}x${width}`) => ({ id, materialId, length, width });

  it('are filled before a new sheet, up to their very edges', () => {
    const { sheets, perMaterial } = optimize([panel(1000, 500), panel(600, 500, 2)], sampleSettings, [offcut(1000, 500)]);
    expect(sheets.map((s) => [s.sheetNumber, s.stockOffcut?.id, s.placements.length])).toEqual([[1, undefined, 2], [2, '1000x500', 1]]);
    // Only whole sheets are counted.
    expect(perMaterial[0]!.sheets).toBe(1);
  });

  it('can make a new sheet unnecessary', () => {
    const { sheets, perMaterial } = optimize([panel(600, 500, 2)], sampleSettings, [offcut(1300, 520)]);
    expect(perMaterial[0]!.sheets).toBe(0);
    expect(sheets).toHaveLength(1);
    expect(perMaterial[0]!.utilisation).toBe(Math.round((2 * 600 * 500 * 10_000) / (1300 * 520)));
  });

  it('are left alone if nothing fits, the grain is wrong or the material is another', () => {
    const wrong = [offcut(400, 400), offcut(500, 1000), offcut(1000, 500, SAMPLE_IDS.backPly6)];
    const panels = [panel(1000, 500)];
    expect(optimize(panels, sampleSettings, wrong)).toEqual(optimize(panels, sampleSettings));
    expect(fittingOffcuts(panels, sampleSettings, [...wrong, offcut(1000, 500)]).map((o) => o.id)).toEqual(['1000x500']);
  });

  it('keep every piece, once, and stay cuttable on a panel saw', () => {
    const panels = [wardrobe, kitchen, tvUnit].flatMap((p) => buildPanels(p, sampleSettings, newRecord));
    const count = (r: OptimizeResult) => {
      const pieces: Record<string, number> = {};
      for (const { panelId } of r.sheets.flatMap((s) => s.placements)) pieces[panelId] = (pieces[panelId] ?? 0) + 1;
      return pieces;
    };
    const plain = optimize(panels, sampleSettings);
    const result = optimize(panels, sampleSettings, [offcut(1500, 700), offcut(900, 610), offcut(2100, 400), offcut(800, 800, SAMPLE_IDS.laminatePly18)]);
    expect(result.sheets.filter((s) => s.stockOffcut).length).toBeGreaterThan(1);
    expect(count(result)).toEqual(count(plain));
    for (const { placements, offcuts, stockOffcut } of result.sheets) {
      expect(canBeSawn([...placements, ...offcuts], sampleSettings.rules.kerf)).toBe(true);
      if (stockOffcut) expect(placements.every((p) => p.x + p.length <= stockOffcut.length && p.y + p.width <= stockOffcut.width)).toBe(true);
    }
  });
});
