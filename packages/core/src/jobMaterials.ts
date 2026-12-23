import type { BoardRole, HardwareItem, HardwareKind, MaterialSet, PanelFaces, Settings } from './types';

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
    finish: {},
  };
}

export const firstOfKind = (settings: Settings, kind: HardwareKind): HardwareItem | undefined =>
  settings.hardware.find((h) => h.kind === kind);

/** Only the material fields, for example of a product. */
export function pickMaterials(from: MaterialSet): MaterialSet {
  const { carcassMaterialId, backMaterialId, shutterMaterialId, carcassEdgeBandId, shutterEdgeBandId } = from;
  return {
    carcassMaterialId, backMaterialId, shutterMaterialId, carcassEdgeBandId, shutterEdgeBandId,
    // Always there, so that it also replaces the finish of a product.
    finish: from.finish ?? {},
  };
}

const ID_KEYS = [
  'carcassMaterialId', 'backMaterialId', 'shutterMaterialId', 'carcassEdgeBandId', 'shutterEdgeBandId',
] as const satisfies (keyof MaterialSet)[];
const ROLES: BoardRole[] = ['carcass', 'back', 'shutter'];

/** The set, with the default for anything that is no longer in the settings. */
export function availableMaterials(set: MaterialSet, settings: Settings): MaterialSet {
  const ids = new Set([...settings.materials, ...settings.edgeBands].map((item) => item.id));
  const result = defaultMaterials(settings);
  for (const key of ID_KEYS) {
    if (ids.has(set[key])) result[key] = set[key];
  }
  const known = (id: string | undefined) => (settings.laminates.some((l) => l.id === id) ? id : undefined);
  const finish: MaterialSet['finish'] = {};
  for (const role of ROLES) {
    const faces = makeFaces(known(set.finish?.[role]?.outer), known(set.finish?.[role]?.inner));
    if (faces.outer || faces.inner) finish[role] = faces;
  }
  return { ...result, finish };
}

/** Leaves out the sides without sunmica. */
export function makeFaces(outer: string | undefined, inner: string | undefined): PanelFaces {
  return { ...(outer && { outer }), ...(inner && { inner }) };
}

export function sameMaterials(a: MaterialSet, b: MaterialSet): boolean {
  return (
    ID_KEYS.every((key) => a[key] === b[key]) &&
    ROLES.every((role) =>
      a.finish?.[role]?.outer === b.finish?.[role]?.outer && a.finish?.[role]?.inner === b.finish?.[role]?.inner)
  );
}
