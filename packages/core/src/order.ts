import { hardwareAmount } from './costing/rates';
import { cutSize } from './cutSize';
import { buildHardware, buildPanels } from './products/build';
import type { HardwareKind, NewRecord, Order, Panel, Product, Settings } from './types';

/** Why a product can't be made as entered, or null if it can. */
export function productProblem(product: Product, settings: Settings): string | null {
  const { materials, edgeBands, hardware } = settings;
  const ofKind = (kind: HardwareKind) => hardware.filter((h) => h.kind === kind);
  // Something can go missing when it is deleted, or its type changed, in Settings.
  const choices: [string, string, { id: string }[]][] = [
    ['carcass material', product.carcassMaterialId, materials],
    ['back material', product.backMaterialId, materials],
    ['shutter material', product.shutterMaterialId, materials],
    ['carcass edge band', product.carcassEdgeBandId, edgeBands],
    ['shutter edge band', product.shutterEdgeBandId, edgeBands],
    ['hinge', product.hingeId, ofKind('hinge')],
    ['handle', product.handleId, ofKind('handle')],
  ];
  if (product.type === 'wardrobe') choices.push(['hanging rod', product.options.rodId, ofKind('rod')]);
  for (const [label, id, list] of choices) {
    if (!list.some((item) => item.id === id)) return `${product.name}: choose a ${label}`;
  }

  try {
    const noRecord: NewRecord = () => ({ id: '', createdAt: '', updatedAt: '' });
    for (const panel of buildPanels(product, settings, noRecord)) {
      const { length, width } = cutSize(panel, edgeBands, settings.rules);
      if (length <= 0 || width <= 0) return `${product.name}: ${panel.name} is too small for its edge band`;
    }
    for (const use of buildHardware(product, settings)) hardwareAmount(use, settings);
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/** Everything that must be put right before the job can be laid out and priced. */
export function orderProblems(order: Order): string[] {
  const { settingsSnapshot: settings } = order;
  const problems = order.products
    .map((product) => productProblem(product, settings))
    .filter((problem) => problem !== null);
  if (order.extraHardware.some((use) => !settings.hardware.some((h) => h.id === use.hardwareId))) {
    problems.push('Extra hardware: choose an item');
  }
  return problems;
}

/** No panels while a product has a problem. `orderProblems` reports it. */
function panelsFor(product: Product, settings: Settings, newRecord: NewRecord): Panel[] {
  return productProblem(product, settings) ? [] : buildPanels(product, settings, newRecord);
}

/** Adds the product, or replaces the one with its id, and rebuilds its panels. */
export function putProduct(order: Order, product: Product, newRecord: NewRecord): Order {
  const exists = order.products.some((p) => p.id === product.id);
  const products = exists
    ? order.products.map((p) => (p.id === product.id ? product : p))
    : [...order.products, product];
  // Panels stay in the order of the products, with hand-added ones last.
  const panels = [
    ...products.flatMap((p) =>
      p.id === product.id
        ? panelsFor(product, order.settingsSnapshot, newRecord)
        : order.panels.filter((panel) => panel.productId === p.id),
    ),
    ...order.panels.filter((panel) => panel.productId === null),
  ];
  return { ...order, products, panels };
}

export function removeProduct(order: Order, productId: string): Order {
  return {
    ...order,
    products: order.products.filter((p) => p.id !== productId),
    panels: order.panels.filter((p) => p.productId !== productId),
  };
}

/** Moves the job to other settings, and rebuilds the panels of all its products. */
export function applySettings(order: Order, settings: Settings, newRecord: NewRecord): Order {
  return {
    ...order,
    settingsSnapshot: settings,
    panels: [
      ...order.products.flatMap((p) => panelsFor(p, settings, newRecord)),
      ...order.panels.filter((p) => p.productId === null),
    ],
  };
}

export function emptyOrder(number: string, settings: Settings, newRecord: NewRecord): Order {
  return {
    ...newRecord(), number, customerId: null, products: [], panels: [], extraHardware: [],
    settingsSnapshot: settings,
  };
}

/** JOB-009 gives JOB-010. Adds a number if there isn't one. */
export function nextOrderNumber(number: string): string {
  const match = /^(.*?)(\d+)$/.exec(number);
  if (!match) return `${number}-2`;
  const digits = match[2]!;
  return match[1]! + String(Number(digits) + 1).padStart(digits.length, '0');
}
