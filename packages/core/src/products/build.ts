import { customLayout } from '../custom/layout';
import type {
  CuttingRules, HardwareUse, Mm, NewRecord, Panel, PanelEdges, PanelEdit, PanelFaces, Product, Settings,
} from '../types';
import { kitchenBaseLayout } from './kitchenBase';
import { hasGrain } from '../sheets';
import type { Box, Part, Place, ProductLayout } from './part';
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
    case 'custom':
      return customLayout(product, settings);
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
  if (product.type === 'custom') return;
  if (product.type === 'tvUnit') wholeNumber('open shelves', product.options.openShelves, 0);
  else wholeNumber('shelves', product.options.shelves, 0);
}

/** The checked layout. Throws if the product is too small for its own parts. */
function checkedLayout(product: Product, settings: Settings): ProductLayout {
  checkInput(product);
  const layout = layoutFor(product, settings);
  const parts = layout.parts.filter((part) => part.places.length > 0);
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

/** One line of the cut list: a part, or a single piece of it, with the changes made by hand. */
interface Line {
  key: string;
  name: string;
  part: Part;
  places: Place[];
  edit: PanelEdit | undefined;
}

function linesOf(product: Product, settings: Settings): Line[] {
  return checkedLayout(product, settings).parts.flatMap((part): Line[] => {
    const { separate, ...edit } = product.panelEdits?.[part.key] ?? {};
    const hasEdit = Object.keys(edit).length > 0;
    if (!separate) return edit.removed ? [] : [{ key: part.key, name: part.name, part, places: part.places, edit: hasEdit ? edit : undefined }];
    return part.places.flatMap((place, i) => {
      const key = `${part.key}#${i + 1}`;
      const own = product.panelEdits?.[key];
      const both = { ...edit, ...own };
      if (both.removed) return [];
      return [{ key, name: `${part.name} ${i + 1}`, part, places: [place], edit: hasEdit || own ? both : undefined }];
    });
  });
}

function facesFor(part: Part, product: Product): PanelFaces | undefined {
  const faces = product.finish?.[part.board];
  return faces?.outer || faces?.inner ? faces : undefined;
}

/** All panels for a product, with quantities for all its units. */
export function buildPanels(product: Product, settings: Settings, newRecord: NewRecord): Panel[] {
  const materialIds = {
    carcass: product.carcassMaterialId,
    back: product.backMaterialId,
    shutter: product.shutterMaterialId,
  };
  return linesOf(product, settings).map(({ key, name, part, places, edit }) => {
    const materialId = edit?.materialId ?? materialIds[part.board];
    const faces = edit?.faces ?? facesFor(part, product);
    const panel: Panel = {
      ...newRecord(),
      productId: product.id,
      partKey: key,
      name,
      length: part.length,
      width: part.width,
      // One that was deleted in Setup is reported by `panelProblem`.
      thickness: settings.materials.find((m) => m.id === materialId)?.thickness ?? 0,
      quantity: places.length * product.quantity,
      grain: part.grain ?? 'length',
      edges: edgesFor(part, product),
      source: edit ? 'edited' : 'template',
      ...edit,
      materialId,
      ...(faces && { faces }),
    };
    // Without a grain to follow, a piece can lie either way, whatever was chosen for the part.
    return hasGrain(panel, settings) ? panel : { ...panel, grain: 'none' };
  });
}

/** Pieces of a part in one unit, or 1 if they are listed separately already. */
export function piecesPerUnit(product: Product, settings: Settings, partKey: string): number {
  return linesOf(product, settings).find((line) => line.key === partKey)?.places.length ?? 1;
}

/** One board of a product, as it is in the finished unit. */
export interface ModelPiece {
  partKey: string;
  name: string;
  board: Part['board'];
  materialId: string;
  faces: PanelFaces;
  place: Place;
}

export interface ProductModel {
  pieces: ModelPiece[];
  rods: Box[];
}

/**
 * One unit of a product as blocks, for the drawings and the 3D view. Sizes typed in the cut
 * list aren't shown, as there is no telling where such a piece would go.
 */
export function productModel(product: Product, settings: Settings): ProductModel {
  const panels = buildPanels(product, settings, () => ({ id: '', createdAt: '', updatedAt: '' }));
  return {
    rods: checkedLayout(product, settings).rods,
    pieces: linesOf(product, settings).flatMap((line, i) => {
      const { name, materialId, faces = {}, quantity, length, width } = panels[i]!;
      // A back that is wider than a sheet comes in several pieces.
      const cuts = line.key === 'back' ? Math.max(1, Math.round(quantity / product.quantity)) : 1;
      const cutSide = width < line.part.width ? line.part.width : length < line.part.length ? line.part.length : null;
      return line.places
        .flatMap((place) => (cutSide === null ? [place] : cutPlace(place, cuts, cutSide)))
        .map((place) => ({ partKey: line.key, name, board: line.part.board, materialId, faces, place }));
    }),
  };
}

/** The place of a panel that is cut into equal pieces across the side of this size. */
function cutPlace(place: Place, count: number, side: number): Place[] {
  const { x, y, width, height } = place;
  return Array.from({ length: count }, (_, i) =>
    width === side
      ? { ...place, x: x + (i * width) / count, width: width / count }
      : { ...place, y: y + (i * height) / count, height: height / count },
  );
}

/** Hinges for one door. */
export function hingesForDoor(height: Mm, rules: CuttingRules): number {
  const step = rules.hingeSteps.find((s) => height <= s.upTo);
  return step ? step.count : rules.hingesAboveLastStep;
}

/** Hinges, handles, rods, channels and sliding fittings for all units of a product. */
export function buildHardware(product: Product, settings: Settings): HardwareUse[] {
  const { hinged, handles, hardware } = checkedLayout(product, settings);
  const hinges = hinged.reduce((n, door) => n + door.count * hingesForDoor(door.height, settings.rules), 0);
  return [
    { hardwareId: product.hingeId, quantity: hinges },
    { hardwareId: product.handleId, quantity: handles },
    ...hardware,
  ]
    .filter((use) => use.quantity > 0)
    .map((use) => ({ ...use, quantity: use.quantity * product.quantity }));
}
