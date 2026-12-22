import type { CuttingRules, GrainDirection, Mm, ProductBase, Settings, SheetMaterial } from '../types';

/** The materials, rules and depths that all product formulas share. */
export interface ProductContext {
  rules: CuttingRules;
  carcass: SheetMaterial;
  back: SheetMaterial;
  shutter: SheetMaterial;
  /** Width between the two outer sides. */
  innerWidth: Mm;
  /** Depth of sides, top and bottom. */
  carcassDepth: Mm;
  /** Depth in front of the back panel. */
  usableDepth: Mm;
  shelfDepth: Mm;
  shelfGrain: GrainDirection;
}

export function productContext(product: ProductBase, settings: Settings): ProductContext {
  const material = (id: string): SheetMaterial => {
    const found = settings.materials.find((m) => m.id === id);
    if (!found) throw new Error(`Material not found: ${id}`);
    return found;
  };
  const { rules } = settings;
  const carcass = material(product.carcassMaterialId);
  const back = material(product.backMaterialId);
  const shutter = material(product.shutterMaterialId);

  const depthBehindShutter = product.depth - shutter.thickness;
  // An overlay back is fixed behind the carcass, so the carcass is that much shallower.
  const carcassDepth =
    rules.backMethod === 'overlay' ? depthBehindShutter - back.thickness : depthBehindShutter;
  // A grooved back also loses the strip between the groove and the rear edge.
  const usableDepth =
    depthBehindShutter -
    back.thickness -
    (rules.backMethod === 'groove' ? rules.grooveSetback : 0);

  return {
    rules,
    carcass,
    back,
    shutter,
    innerWidth: product.width - 2 * carcass.thickness,
    carcassDepth,
    usableDepth,
    shelfDepth: usableDepth - rules.shelfSetback,
    shelfGrain: rules.shelvesCanTurn ? 'none' : 'length',
  };
}

/**
 * One dimension of the back panel.
 * @param inner space between the panels that hold the back
 * @param outer full size it covers when fixed behind the carcass
 * @param grooves how many of the two ends sit in a groove
 */
export function backDimension(rules: CuttingRules, inner: Mm, outer: Mm, grooves: 1 | 2 = 2): Mm {
  switch (rules.backMethod) {
    case 'groove':
      return inner + grooves * rules.grooveDepth - rules.backClearance;
    case 'overlay':
      return outer - rules.backClearance;
    case 'inset':
      return inner - rules.backClearance;
  }
}
