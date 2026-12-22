import type {
  CuttingRules, HardwareUse, Mm, NewRecord, Panel, PanelEdges, Product, Settings,
} from '../types';
import { kitchenBaseLayout } from './kitchenBase';
import type { Part, ProductLayout } from './part';
import { tvUnitLayout } from './tvUnit';
import { wardrobeLayout } from './wardrobe';

function layoutFor(product: Product, settings: Settings): ProductLayout {
  switch (product.type) {
    case 'wardrobe':
      return wardrobeLayout(product, settings);
    case 'kitchenBase':
      return kitchenBaseLayout(product, settings);
    case 'tvUnit':
      return tvUnitLayout(product, settings);
  }
}

function checkInput(product: Product): void {
  const wholeNumber = (label: string, value: number, min: number): void => {
    if (!Number.isInteger(value) || value < min) {
      throw new Error(`${product.name}: ${label} must be a whole number of at least ${min}`);
    }
  };
  wholeNumber('width', product.width, 1);
  wholeNumber('height', product.height, 1);
  wholeNumber('depth', product.depth, 1);
  wholeNumber('quantity', product.quantity, 1);
  if (product.type === 'tvUnit') wholeNumber('open shelves', product.options.openShelves, 0);
  else wholeNumber('shelves', product.options.shelves, 0);
}

/** The checked layout. Throws if the product is too small for its own parts. */
function checkedLayout(product: Product, settings: Settings): ProductLayout {
  checkInput(product);
  const layout = layoutFor(product, settings);
  const parts = layout.parts.filter((part) => part.quantity > 0);
  for (const part of parts) {
    if (part.length <= 0 || part.width <= 0) {
      throw new Error(`${product.name}: too small, there is no room for this part: ${part.name}`);
    }
  }
  return { ...layout, parts };
}

function edgesFor(part: Part, product: Product): PanelEdges {
  const bandId = part.board === 'shutter' ? product.shutterEdgeBandId : product.carcassEdgeBandId;
  return Object.fromEntries((part.banded ?? []).map((edge) => [edge, bandId]));
}

/** All panels for a product, with quantities for all its units. */
export function buildPanels(product: Product, settings: Settings, newRecord: NewRecord): Panel[] {
  const materialIds = {
    carcass: product.carcassMaterialId,
    back: product.backMaterialId,
    shutter: product.shutterMaterialId,
  };
  return checkedLayout(product, settings).parts.flatMap((part) => {
    const edit = product.panelEdits?.[part.key];
    if (edit?.removed) return [];
    const material = settings.materials.find((m) => m.id === materialIds[part.board])!;
    const panel: Panel = {
      ...newRecord(),
      productId: product.id,
      partKey: part.key,
      name: part.name,
      length: part.length,
      width: part.width,
      thickness: material.thickness,
      materialId: material.id,
      quantity: part.quantity * product.quantity,
      grain: part.grain ?? 'length',
      edges: edgesFor(part, product),
      source: edit ? 'edited' : 'template',
      ...edit,
    };
    // A plain board has no grain to follow, whatever was chosen for the part.
    return [material.hasGrain ? panel : { ...panel, grain: 'none' }];
  });
}

/** Hinges for one door. */
export function hingesForDoor(height: Mm, rules: CuttingRules): number {
  const step = rules.hingeSteps.find((s) => height <= s.upTo);
  return step ? step.count : rules.hingesAboveLastStep;
}

/** Hinges, handles and hanging rods for all units of a product. */
export function buildHardware(product: Product, settings: Settings): HardwareUse[] {
  const { doors, rod } = checkedLayout(product, settings);
  const doorCount = doors.count * product.quantity;
  const uses: HardwareUse[] = [
    { hardwareId: product.hingeId, quantity: doorCount * hingesForDoor(doors.height, settings.rules) },
    { hardwareId: product.handleId, quantity: doorCount },
  ];
  if (rod) uses.push({ hardwareId: rod.hardwareId, quantity: rod.count * product.quantity, length: rod.length });
  return uses;
}
