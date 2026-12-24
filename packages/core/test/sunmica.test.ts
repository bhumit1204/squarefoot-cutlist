import { describe, expect, it } from 'vitest';
import {
  blanksOf, buildPanels, calculateCost, editPanel, joinPieces, optimize, orderProblems, orderToCut, piecesPerUnit, productModel, putProduct, quotationAmounts, removeProduct, saveProduct, separatePieces, setJobMaterials, type Order, type Panel, type Product,
} from '../src';
import { SAMPLE_IDS, sampleOrder, sampleSettings } from '../src/samples';
import { panelsByKey, recordFactory, wardrobe, withRules, box } from './helpers';

const { oakLaminate: oak, whiteLaminate: white } = SAMPLE_IDS;
const empty: Order = { ...sampleOrder, products: [], panels: [], extraHardware: [] };
const orderWith = (...products: Product[]) =>
  products.reduce((order, p) => saveProduct(order, p, recordFactory()), empty);
const find = (order: Order, partKey: string) => order.panels.find((p) => p.partKey === partKey)!;

describe('sunmica', () => {
  const finished = { ...wardrobe, finish: { carcass: { outer: white, inner: oak }, shutter: { outer: oak } } };

  it('goes on the boards it was chosen for', () => {
    const p = panelsByKey(finished);
    expect([p.shelf!.faces, p.door!.faces, p.back!.faces]).toEqual([{ outer: white, inner: oak }, { outer: oak }, undefined]);
  });

  it('counts in the thickness of the boards, so that the parts still fit', () => {
    // Carcass 18 + 0.8 + 1 = 19.8, so 20. Inner width 1200 - 40 = 1160, bays (1160 - 20) / 2 = 570
    // Shutter 19, so the carcass is 581 deep, and shelves 581 - 24 - 20 = 537
    const p = panelsByKey(finished);
    expect([p.top!.length, p.side!.width, p.shelf!.length, p.shelf!.width]).toEqual([1160, 581, 569, 537]);
    expect(p.shelf!.thickness).toBe(18); // The board to buy
    const plain = panelsByKey(finished, withRules({ allowForLaminate: false }));
    expect([plain.top!.length, plain.shelf!.length]).toEqual([1164, 572]);
  });

  it('is cut a little larger than the board', () => {
    const door = panelsByKey(finished).door!;
    // Door 2019 × 595, less 2 mm band on each edge = 2015 × 591, plus 5 to trim
    expect(blanksOf(door, sampleSettings).map(({ face, length, width }) => [face, length, width])).toEqual([
      [undefined, 2015, 591], ['outer', 2020, 596],
    ]);
  });
  it('has no more to trim than the sheet allows', () => {
    const panel: Panel = { ...panelsByKey(finished).door!, edges: {}, length: 2418, width: 1200 };
    // Usable sheet: 2440 - 20 = 2420 by 1200
    expect(blanksOf(panel, sampleSettings)[1]).toMatchObject({ length: 2420, width: 1200 });
  });

  it('gets sheets of its own, all charged', () => {
    const shutters = { shutter: { outer: oak, inner: oak } };
    const order = orderWith({ ...wardrobe, finish: shutters });
    const plain = orderWith(wardrobe);
    const layout = optimize(order.panels, sampleSettings);
    // Two doors with two sides each: 4 pieces of 2020 × 596, two on a sheet
    const sheets = layout.sheets.filter((s) => s.materialId === oak);
    expect(sheets.map((s) => s.placements.length)).toEqual([2, 2]);
    expect(sheets.flatMap((s) => s.placements).map((p) => p.face).sort()).toEqual(['inner', 'inner', 'outer', 'outer']);

    const cost = calculateCost(order, layout);
    expect(cost.sheets.find((s) => s.materialId === oak)).toEqual({ materialId: oak, sheets: 2, amount: 3_300_00 });
    const before = calculateCost(plain, optimize(plain.panels, sampleSettings));
    expect(cost.cost - before.cost).toBe(3_300_00);
  });
  it('is part of the price of its product', () => {
    const order = orderWith({ ...wardrobe, finish: { shutter: { outer: oak } } }, { ...wardrobe, id: 'plain', name: 'Plain' });
    const layout = optimize(order.panels, sampleSettings);
    const [a, b] = quotationAmounts(order, layout, { stateCode: '27' }, 'cost').lines;
    // One sheet of 1650 plus 20% margin. The boards differ by a mm of depth.
    expect(Math.abs(a!.amount - b!.amount - 1_980_00)).toBeLessThan(50_00);
  });
  it('follows its pattern, also on a board without grain', () => {
    const mdf = { ...wardrobe, shutterMaterialId: SAMPLE_IDS.mdf18 };
    expect(panelsByKey(mdf).door!.grain).toBe('none');
    const door = panelsByKey({ ...mdf, finish: { shutter: { outer: oak } } }).door!;
    expect(door.grain).toBe('length');
    const turned = { ...door, grain: 'width' as const };
    const layout = optimize([turned], sampleSettings);
    // 2020 across a 1200 wide sheet doesn't fit, but the plain board can still lie either way
    expect(layout.unplaced).toMatchObject([{ face: 'outer', quantity: 2 }]);
  });
  it('must be in Setup', () => {
    expect(orderProblems(orderWith({ ...wardrobe, finish: { shutter: { outer: 'gone' } } }))).toEqual(['Wardrobe: choose the sunmica again']);
  });
  it('follows the job, unless a product has materials of its own', () => {
    const order = orderWith(wardrobe, { ...wardrobe, id: 'own', ownMaterials: true });
    const done = setJobMaterials(order, { finish: { shutter: { outer: oak } } }, recordFactory());
    expect(done.panels.filter((p) => p.partKey === 'door').map((p) => p.faces)).toEqual([{ outer: oak }, undefined]);
    const off = setJobMaterials(done, { finish: {} }, recordFactory());
    expect(find(off, 'door').faces).toBeUndefined();
  });
});

describe('changing the material of one part', () => {
  it('changes only that part, and survives a new size', () => {
    let order = orderWith(wardrobe);
    order = editPanel(order, find(order, 'shelf'), { materialId: SAMPLE_IDS.mdf18, faces: { outer: oak } }, recordFactory());
    order = saveProduct(order, { ...order.products[0]!, width: 1500 }, recordFactory());
    expect(find(order, 'shelf')).toMatchObject({ materialId: SAMPLE_IDS.mdf18, faces: { outer: oak }, length: 722, source: 'edited' });
    expect(find(order, 'loftShelf').materialId).toBe(SAMPLE_IDS.ply18);
  });
  it('can take the sunmica off', () => {
    let order = orderWith({ ...wardrobe, finish: { carcass: { outer: white } } });
    order = editPanel(order, find(order, 'shelf'), { faces: {} }, recordFactory());
    expect(find(order, 'shelf').faces).toEqual({});
  });
  it('keeps a wide back in pieces', () => {
    let order = orderWith({ ...wardrobe, width: 1800 });
    expect(find(order, 'back').quantity).toBe(2);
    order = editPanel(order, find(order, 'back'), { materialId: SAMPLE_IDS.mdf18 }, recordFactory());
    expect(find(order, 'back')).toMatchObject({ quantity: 2, materialId: SAMPLE_IDS.mdf18 });
    // And one piece again when it fits
    order = saveProduct(order, { ...order.products[0]!, width: 1200 }, recordFactory());
    expect(find(order, 'back')).toMatchObject({ quantity: 1, materialId: SAMPLE_IDS.mdf18, width: 1178 });
  });
});

describe('separate pieces', () => {
  it('get a line each, and can differ', () => {
    let order = orderWith({ ...wardrobe, quantity: 2 });
    const plain = optimize(order.panels, sampleSettings).sheets.length;
    expect(piecesPerUnit(order.products[0]!, sampleSettings, 'door')).toBe(2);
    order = separatePieces(order, find(order, 'door'), recordFactory());
    expect(order.panels.filter((p) => p.partKey?.startsWith('door')).map((p) => [p.partKey, p.name, p.quantity])).toEqual([
      ['door#1', 'Door 1', 2], ['door#2', 'Door 2', 2],
    ]);
    expect(optimize(order.panels, sampleSettings).sheets.length).toBe(plain);
    order = editPanel(order, find(order, 'door#2'), { faces: { outer: oak } }, recordFactory());
    expect([find(order, 'door#1').faces, find(order, 'door#2').faces]).toEqual([undefined, { outer: oak }]);
    expect(piecesPerUnit(order.products[0]!, sampleSettings, 'door#2')).toBe(1);
    const doors = productModel(order.products[0]!, sampleSettings).pieces.filter((p) => p.board === 'shutter');
    expect(doors.map((d) => d.faces.outer)).toEqual([undefined, oak]);

    order = joinPieces(order, find(order, 'door#1'), recordFactory());
    expect(find(order, 'door')).toMatchObject({ quantity: 4, source: 'template' });
  });
});

describe('a panel added by hand for a product', () => {
  const extra: Panel = {
    ...recordFactory()(), id: 'extra', productId: null, partKey: null, name: 'Extra shelf', length: 572, width: 538, thickness: 18,
    materialId: SAMPLE_IDS.ply18, quantity: 1, grain: 'length', edges: {}, source: 'manual',
    belongsTo: { productId: 'wardrobe', partKey: 'shelf' },
  };
  const order = { ...orderWith({ ...wardrobe, sqftRate: 1_000_00 }) };
  const withExtra = { ...order, panels: [...order.panels, extra] };
  const layout = optimize(withExtra.panels, sampleSettings);
  const lines = (pricing: 'cost' | 'sqft') => quotationAmounts(orderToCut(withExtra), layout, { stateCode: '27' }, pricing).lines;

  it('is charged with it, or on top when the product has a rate per sq.ft.', () => {
    expect(lines('cost').map((l) => l.description)).toEqual(['Wardrobe']);
    expect(lines('sqft').map((l) => l.description)).toEqual(['Wardrobe', 'Additional items']);
  });
  it('stays when the product changes, and goes when it is deleted', () => {
    expect(putProduct(withExtra, wardrobe, recordFactory()).panels.some((p) => p.id === 'extra')).toBe(true);
    expect(removeProduct(withExtra, 'wardrobe').panels).toEqual([]);
  });
});

describe('where the shelves of a wardrobe are', () => {
  const shelfX = (product: Product) => productModel(product, sampleSettings).pieces.find((p) => p.partKey === 'shelf')!.place.x;
  const on = (shelvesOn?: 'left' | 'middle' | 'right', doors: 2 | 3 = 2, width = 1200) =>
    ({ ...wardrobe, width, options: { ...wardrobe.options, doors, ...(shelvesOn && { shelvesOn }) } });

  it('is on the right unless chosen', () => {
    // Right bay from 18 + 573 + 18 = 609, left from 18, with half of the clearance
    expect([on(), on('right'), on('left'), on('middle')].map(shelfX)).toEqual([609.5, 609.5, 18.5, 609.5]);
    // Three bays of 576: 18, 612, 1206
    expect([on('left', 3, 1800), on('middle', 3, 1800), on('right', 3, 1800)].map(shelfX)).toEqual([18.5, 612.5, 1206.5]);
  });
  it('does not change the cut list', () => {
    const sizes = (p: Product) => buildPanels(p, sampleSettings, recordFactory()).map((x) => [x.name, x.length, x.width, x.quantity]);
    expect(sizes(on('left'))).toEqual(sizes(on()));
  });
});

it('a custom box is priced like the others', () => {
  const order = orderWith(box);
  expect(orderProblems(order)).toEqual([]);
  expect(calculateCost(order, optimize(order.panels, sampleSettings)).price).toBeGreaterThan(0);
});
