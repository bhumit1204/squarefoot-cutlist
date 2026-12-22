import type { MaterialSet, Settings } from './types';

/** Boards at least this thick are offered for carcasses and shutters, thinner ones for backs. */
const THICK_BOARD = 12;

/** Sensible first choices, for a job that has nothing to copy from. */
export function defaultMaterials({ materials, edgeBands }: Settings): MaterialSet {
  const board = materials.find((m) => m.thickness >= THICK_BOARD) ?? materials[0]!;
  const back = materials.find((m) => m.thickness < THICK_BOARD) ?? materials[0]!;
  const bands = [...edgeBands].sort((a, b) => a.thickness - b.thickness);
  return {
    carcassMaterialId: board.id,
    backMaterialId: back.id,
    shutterMaterialId: board.id,
    carcassEdgeBandId: bands[0]!.id,
    shutterEdgeBandId: bands.at(-1)!.id,
  };
}

/** Only the material fields, for example of a product. */
export function pickMaterials(from: MaterialSet): MaterialSet {
  const { carcassMaterialId, backMaterialId, shutterMaterialId, carcassEdgeBandId, shutterEdgeBandId } = from;
  return { carcassMaterialId, backMaterialId, shutterMaterialId, carcassEdgeBandId, shutterEdgeBandId };
}

/** The set, with the default for anything that is no longer in the settings. */
export function availableMaterials(set: MaterialSet, settings: Settings): MaterialSet {
  const ids = new Set([...settings.materials, ...settings.edgeBands].map((item) => item.id));
  const result = defaultMaterials(settings);
  for (const key of Object.keys(result) as (keyof MaterialSet)[]) {
    if (ids.has(set[key])) result[key] = set[key];
  }
  return result;
}

export function sameMaterials(a: MaterialSet, b: MaterialSet): boolean {
  return (Object.keys(pickMaterials(a)) as (keyof MaterialSet)[]).every((key) => a[key] === b[key]);
}
