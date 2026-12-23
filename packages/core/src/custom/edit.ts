import { productContext } from '../products/context';
import type { CustomProduct, Mm, NewRecord, Section, SectionFront, Settings } from '../types';
import { WIDEST_DOOR } from '../wardrobeDoors';
import { customLayout } from './layout';
import { hasFronts, hasOverlay, pathTo, replaceSection } from './tree';

/** The changes that the drag-and-drop view makes. Each returns a new product. */

/** The smallest opening that a shelf, partition or drag can leave. */
export const SMALLEST_OPENING: Mm = 50;
const DRAWER_HEIGHT = 200;
const MOST_DRAWERS = 4;
/** Wider openings start with 3 sliding doors. */
const WIDE_SLIDING = 1800;

type Direction = NonNullable<Section['split']>['into'];

const withRoot = (product: CustomProduct, root: Section): CustomProduct => ({
  ...product, options: { ...product.options, root },
});
const change = (product: CustomProduct, id: string, edit: (section: Section) => Section) =>
  withRoot(product, replaceSection(product.options.root, id, edit));

const boardThickness = (product: CustomProduct, settings: Settings) =>
  productContext(product, settings, hasOverlay(product.options.root)).carcass.thickness;

/** The section with its sizes in mm, as they are now. They only have to be in proportion otherwise. */
function withRealSizes(section: Section, openings: ReturnType<typeof customLayout>['openings']): Section {
  if (!section.split) return section;
  const { into, sections } = section.split;
  const side = into === 'columns' ? 'width' : 'height';
  return { ...section, split: { into, sections: sections.map((s) => ({ ...s, size: openings.get(s.id)![side] })) } };
}

/** What a section holds, without its place in the tree. */
const contentOf = ({ id: _, size: __, ...content }: Section) => content;

/** What goes in each half when something is put in the middle of a section with contents. */
function shareContents({ drawers, rod }: Section, into: Direction, first: Mm, second: Mm): [Partial<Section>, Partial<Section>] {
  const both = { ...(drawers && { drawers }), ...(rod && { rod }) };
  if (into === 'columns') return [both, both];
  // A shelf above or below hanging clothes leaves the rod in the larger part. Drawers stay at the bottom.
  if (rod) return first > second ? [{ rod }, {}] : [{}, { rod }];
  return [{}, both];
}

/**
 * Puts a partition (columns) or a shelf (rows) in a section that isn't split.
 * @param at its middle, from the left or the top of the section
 */
export function addDivider(
  product: CustomProduct, settings: Settings, sectionId: string, into: Direction, at: Mm, newRecord: NewRecord,
): CustomProduct {
  const { openings } = customLayout(product, settings);
  const path = pathTo(product.options.root, sectionId);
  const section = path.at(-1);
  const opening = openings.get(sectionId);
  if (!section || !opening || section.split) return product;

  const t = boardThickness(product, settings);
  const room = (into === 'columns' ? opening.width : opening.height) - t;
  if (room < 2 * SMALLEST_OPENING) return product;
  const first = Math.min(room - SMALLEST_OPENING, Math.max(SMALLEST_OPENING, Math.round(at - t / 2)));
  const second = room - first;
  const [a, b] = shareContents(section, into, first, second);

  const parent = path.at(-2);
  if (parent?.split?.into === into && !section.front) {
    // Next to the others, instead of a split inside a split.
    return change(product, parent.id, (p) => {
      const sections = withRealSizes(p, openings).split!.sections.flatMap((s) =>
        s.id === sectionId ? [{ id: s.id, size: first, ...a }, { id: newRecord().id, size: second, ...b }] : [s],
      );
      return { ...p, split: { into, sections } };
    });
  }
  return change(product, sectionId, ({ id, size, front }) => ({
    id, size, ...(front && { front }),
    split: { into, sections: [{ id: newRecord().id, size: first, ...a }, { id: newRecord().id, size: second, ...b }] },
  }));
}

/**
 * Moves the board after section `index` of a split. The sections on both sides of it change.
 * @param at its middle, from the left or the top of the split
 */
export function moveDivider(product: CustomProduct, settings: Settings, splitId: string, index: number, at: Mm): CustomProduct {
  const { openings } = customLayout(product, settings);
  const t = boardThickness(product, settings);
  return change(product, splitId, (parent) => {
    const { into, sections } = withRealSizes(parent, openings).split!;
    const [a, b] = [sections[index], sections[index + 1]];
    if (!a || !b) return parent;
    const start = sections.slice(0, index).reduce((sum, s) => sum + s.size + t, 0);
    const room = a.size + b.size;
    const least = Math.min(SMALLEST_OPENING, Math.floor(room / 2));
    const first = Math.min(room - least, Math.max(least, Math.round(at - t / 2) - start));
    const next = sections.map((s, i) => (i === index ? { ...s, size: first } : i === index + 1 ? { ...s, size: room - first } : s));
    return { ...parent, split: { into, sections: next } };
  });
}

/** Gives a section an exact width or height. The one next to it takes up the difference. */
export function resizeSection(product: CustomProduct, settings: Settings, id: string, size: Mm): CustomProduct {
  const parent = pathTo(product.options.root, id).at(-2);
  if (!parent?.split) return product;
  const { openings } = customLayout(product, settings);
  const t = boardThickness(product, settings);
  const { sections } = withRealSizes(parent, openings).split!;
  const index = sections.findIndex((s) => s.id === id);
  const start = sections.slice(0, index).reduce((sum, s) => sum + s.size + t, 0);
  const isLast = index === sections.length - 1;
  return isLast
    ? moveDivider(product, settings, parent.id, index - 1, start + sections[index]!.size - size - t / 2)
    : moveDivider(product, settings, parent.id, index, start + size + t / 2);
}

export function spaceEvenly(product: CustomProduct, splitId: string): CustomProduct {
  return change(product, splitId, (section) =>
    section.split
      ? { ...section, split: { ...section.split, sections: section.split.sections.map((s) => ({ ...s, size: 1 })) } }
      : section);
}

/** Takes out the board after section `index` of a split, so that two sections become one. */
export function removeDivider(product: CustomProduct, settings: Settings, splitId: string, index: number): CustomProduct {
  const { openings } = customLayout(product, settings);
  const t = boardThickness(product, settings);
  return change(product, splitId, (parent) => {
    const { into, sections } = withRealSizes(parent, openings).split!;
    const [a, b] = [sections[index], sections[index + 1]];
    if (!a || !b) return parent;
    const isEmpty = (s: Section) => Object.keys(contentOf(s)).length === 0;
    const merged: Section = { ...contentOf(isEmpty(a) ? b : a), id: a.id, size: a.size + b.size + t };
    const rest = sections.flatMap((s, i) => (i === index ? [merged] : i === index + 1 ? [] : [s]));
    if (rest.length > 1) return { ...parent, split: { into, sections: rest } };
    const { front = merged.front } = parent;
    return { ...contentOf(merged), id: parent.id, size: parent.size, ...(front && { front }) };
  });
}

function withoutFronts({ front: _, ...section }: Section): Section {
  if (!section.split) return section;
  return { ...section, split: { ...section.split, sections: section.split.sections.map(withoutFronts) } };
}

/** Sets or removes the doors over a section. Doors further inside it go. */
export function setFront(product: CustomProduct, id: string, front: SectionFront | undefined): CustomProduct {
  return change(product, id, (section) => (front ? { ...withoutFronts(section), front } : withoutFronts(section)));
}

/** The sections that a door dropped on one of them would cover: one section, or neighbours in a split. */
export interface FrontTarget {
  /** The section itself, or the split that the neighbours are in. */
  id: string;
  from?: number;
  to?: number;
}

/**
 * A door is meant for a whole bay, not for the space between two shelves. So it covers everything
 * above and below that has no front yet. Sliding doors go sideways over partitions as well.
 * Where there is a door already, it takes its place.
 */
export function frontTarget(product: CustomProduct, sectionId: string, kind: SectionFront['kind']): FrontTarget {
  const path = pathTo(product.options.root, sectionId);
  const existing = path.find((s) => s.front);
  if (existing) return { id: existing.id };

  let covered = path.at(-1)!;
  for (const parent of path.slice(0, -1).reverse()) {
    const { into, sections } = parent.split!;
    if (into === 'columns' && kind === 'hinged') break;
    const index = sections.indexOf(covered);
    let from = index;
    let to = index;
    while (from > 0 && !hasFronts(sections[from - 1]!)) from--;
    while (to < sections.length - 1 && !hasFronts(sections[to + 1]!)) to++;
    if (to - from + 1 < sections.length) return from === to ? { id: covered.id } : { id: parent.id, from, to };
    covered = parent;
  }
  return { id: covered.id };
}

/** Puts doors where `frontTarget` says, as many as suit the width. Returns the section they are on. */
export function addFront(
  product: CustomProduct, settings: Settings, sectionId: string, kind: SectionFront['kind'], newRecord: NewRecord,
): { product: CustomProduct; sectionId: string } {
  const target = frontTarget(product, sectionId, kind);
  let { id } = target;
  let next = product;
  const { openings } = customLayout(product, settings);
  if (target.from !== undefined && target.to !== undefined) {
    const { from, to } = target;
    const t = boardThickness(product, settings);
    const group = newRecord().id;
    next = change(product, id, (parent) => {
      const { into, sections } = withRealSizes(parent, openings).split!;
      const inside = sections.slice(from, to + 1);
      const size = inside.reduce((sum, s) => sum + s.size, 0) + (to - from) * t;
      return { ...parent, split: { into, sections: [...sections.slice(0, from), { id: group, size, split: { into, sections: inside } }, ...sections.slice(to + 1)] } };
    });
    id = group;
  }
  const { width } = customLayout(next, settings).openings.get(id)!;
  const front: SectionFront = kind === 'hinged'
    ? { kind, doors: width > WIDEST_DOOR ? 2 : 1 }
    : { kind, doors: width > WIDE_SLIDING ? 3 : 2 };
  return { product: setFront(next, id, front), sectionId: id };
}

/** Fills a section that isn't split with drawers, a number that suits its height unless given. */
export function setDrawers(product: CustomProduct, settings: Settings, id: string, count?: number): CustomProduct {
  const height = customLayout(product, settings).openings.get(id)?.height ?? 0;
  const drawers = count ?? Math.min(MOST_DRAWERS, Math.max(1, Math.round(height / DRAWER_HEIGHT)));
  return change(product, id, ({ rod: _, drawers: __, ...section }) =>
    section.split || drawers < 1 ? section : { ...section, drawers });
}

export function setRod(product: CustomProduct, id: string, rod: boolean): CustomProduct {
  return change(product, id, ({ drawers: _, rod: __, ...section }) => (rod && !section.split ? { ...section, rod } : section));
}

/** Leaves a section open: no door over it, and nothing in it. */
export function clearSection(product: CustomProduct, id: string): CustomProduct {
  const covering = pathTo(product.options.root, id).find((s) => s.front);
  const open = covering ? setFront(product, covering.id, undefined) : product;
  return change(open, id, ({ drawers: _, rod: __, ...section }) => section);
}
