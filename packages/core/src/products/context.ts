import type { BoardRole, CuttingRules, GrainDirection, Mm, ProductBase, Settings, SheetMaterial } from '../types';
import type { Box } from './part';

/** The materials, rules and depths that all product formulas share. */
export interface ProductContext {
  rules: CuttingRules;
  /** The boards, with any sunmica counted in their thickness. */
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
  /** Where the carcass starts and ends, from the rear of the product. */
  carcassZ: Mm;
  frontZ: Mm;
  /** Where the space in front of the back panel starts. */
  usableZ: Mm;
  shelfGrain: GrainDirection;
}

/** @param hasShutters false if nothing covers the front, so that the carcass takes the full depth */
export function productContext(product: ProductBase, settings: Settings, hasShutters = true): ProductContext {
  const material = (role: BoardRole, id: string): SheetMaterial => {
    const found = settings.materials.find((m) => m.id === id);
    if (!found) throw new Error(`Material not found: ${id}`);
    if (!rules.allowForLaminate) return found;
    const { outer, inner } = product.finish?.[role] ?? {};
    const microns = [outer, inner].reduce(
      (sum, laminate) => sum + (settings.laminates.find((l) => l.id === laminate)?.thickness ?? 0), 0,
    );
    return { ...found, thickness: found.thickness + Math.round(microns / 1000) };
  };
  const { rules } = settings;
  const carcass = material('carcass', product.carcassMaterialId);
  const back = material('back', product.backMaterialId);
  const shutter = material('shutter', product.shutterMaterialId);

  const depthBehindShutter = product.depth - (hasShutters ? shutter.thickness : 0);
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
    carcassZ: depthBehindShutter - carcassDepth,
    frontZ: depthBehindShutter,
    usableZ: depthBehindShutter - usableDepth,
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

/**
 * Where the back panel is.
 * @param innerY where the space it closes starts
 * @param outerY the lowest edge it covers when fixed behind the carcass
 */
export function backPlace(
  c: ProductContext, productWidth: Mm, width: Mm, height: Mm, innerY: Mm, outerY: Mm,
): Box {
  const { backMethod, grooveDepth, backClearance } = c.rules;
  const start = { groove: innerY - grooveDepth, overlay: outerY, inset: innerY }[backMethod];
  return {
    x: (productWidth - width) / 2, y: start + backClearance / 2, z: c.usableZ - c.back.thickness,
    width, height, depth: c.back.thickness,
  };
}
