import { hardwareAmount } from './costing/rates';
import { cutSize } from './cutSize';
import { defaultMaterials } from './jobMaterials';
import { FACES } from './sheets';
import { matchThickness, orderToCut } from './sizeAdjust';
import { allSections } from './custom/tree';
import { buildHardware, buildPanels } from './products/build';
import type { EdgeBandType, HardwareKind, NewRecord, Order, Panel, Product, Settings } from './types';

function hasMissingBand(panel: Panel, edgeBands: EdgeBandType[]): boolean {
  return Object.values(panel.edges).some((id) => id && !edgeBands.some((b) => b.id === id));
}

/** Why a panel can't be cut, or null if it can. Give it the panel from `orderToCut`. */
export function panelProblem(panel: Panel, settings: Settings): string | null {
  if (!settings.materials.some((m) => m.id === panel.materialId)) return `${panel.name}: choose a material`;
  if (hasMissingBand(panel, settings.edgeBands)) return `${panel.name}: choose an edge band`;
  if (FACES.some((face) => panel.faces?.[face] && !settings.laminates.some((l) => l.id === panel.faces![face]))) {
    return `${panel.name}: choose the sunmica again`;
  }
  const { length, width } = cutSize(panel, settings.edgeBands, settings.rules);
  return length <= 0 || width <= 0 ? `${panel.name}: too small to cut` : null;
}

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
  if (product.type === 'custom') {
    const { root, rodId, channelId, slidingId } = product.options;
    const sections = allSections(root);
    if (sections.some((s) => s.rod)) choices.push(['hanging rod', rodId, ofKind('rod')]);
    if (sections.some((s) => s.drawers)) choices.push(['drawer channel', channelId, ofKind('channel')]);
    if (sections.some((s) => s.front?.kind === 'sliding')) choices.push(['sliding door fitting', slidingId, ofKind('sliding')]);
  }
  for (const [label, id, list] of choices) {
    if (!list.some((item) => item.id === id)) return `${product.name}: choose a ${label}`;
  }

  try {
    const noRecord: NewRecord = () => ({ id: '', createdAt: '', updatedAt: '' });
    for (const { outer, inner } of Object.values(product.finish ?? {})) {
      if ([outer, inner].some((id) => id && !settings.laminates.some((l) => l.id === id))) {
        return `${product.name}: choose the sunmica again`;
      }
    }
    for (const panel of buildPanels(product, settings, noRecord)) {
      if (hasMissingBand(panel, edgeBands)) return `${product.name}: choose an edge band for ${panel.name}`;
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
  for (const panel of orderToCut(order).panels) {
    const problem = panelProblem(panel, settings);
    if (problem) problems.push(problem);
  }
  if (order.extraHardware.some((use) => !settings.hardware.some((h) => h.id === use.hardwareId))) {
    problems.push('Extra hardware: choose an item');
  }
  return problems;
}

/**
 * The panels of one product. None while it has a problem, which `orderProblems` reports.
 * Parts that were there before keep their id.
 */
function panelsFor(product: Product, settings: Settings, before: Panel[], newRecord: NewRecord): Panel[] {
  if (productProblem(product, settings)) return [];
  return buildPanels(product, settings, newRecord).map((panel) => {
    const old = before.find((p) => p.productId === product.id && p.partKey === panel.partKey);
    return old ? { ...panel, id: old.id, createdAt: old.createdAt } : panel;
  });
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
        ? panelsFor(product, order.settingsSnapshot, order.panels, newRecord)
        : order.panels.filter((panel) => panel.productId === p.id),
    ),
    ...order.panels.filter((panel) => panel.productId === null),
  ];
  return { ...order, products, panels };
}

/** Also removes the panels that were added by hand for it. */
export function removeProduct(order: Order, productId: string): Order {
  return {
    ...order,
    products: order.products.filter((p) => p.id !== productId),
    panels: order.panels.filter((p) => p.productId !== productId && p.belongsTo?.productId !== productId),
  };
}

/** Moves the job to other settings, and rebuilds the panels of all its products. */
export function applySettings(order: Order, settings: Settings, newRecord: NewRecord): Order {
  return {
    ...order,
    settingsSnapshot: settings,
    panels: [
      ...order.products.flatMap((p) => panelsFor(p, settings, order.panels, newRecord)),
      ...order.panels.filter((p) => p.productId === null).map((p) => matchThickness(p, settings)),
    ],
  };
}

export function emptyOrder(
  number: string, settings: Settings, newRecord: NewRecord, materials = defaultMaterials(settings),
): Order {
  return {
    ...newRecord(), number, customerId: null, materials, products: [], panels: [], sizeAdjustments: [],
    extraHardware: [],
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
