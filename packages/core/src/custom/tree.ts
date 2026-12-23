import type { Section } from '../types';

/** Where a section is in the tree: from the outermost section to the section itself. */
export function pathTo(root: Section, id: string): Section[] {
  if (root.id === id) return [root];
  for (const child of root.split?.sections ?? []) {
    const path = pathTo(child, id);
    if (path.length > 0) return [root, ...path];
  }
  return [];
}

/** The tree with one section replaced. */
export function replaceSection(root: Section, id: string, change: (section: Section) => Section): Section {
  if (root.id === id) return change(root);
  if (!root.split) return root;
  const sections = root.split.sections.map((s) => replaceSection(s, id, change));
  return { ...root, split: { ...root.split, sections } };
}

export function allSections(root: Section): Section[] {
  return [root, ...(root.split?.sections ?? []).flatMap(allSections)];
}

/** Doors or drawers anywhere in it. */
export const hasFronts = (section: Section): boolean =>
  allSections(section).some((s) => s.front !== undefined || (s.drawers ?? 0) > 0);

/** True if something lies over the front of the carcass. Sliding doors run inside it. */
export function hasOverlay(section: Section): boolean {
  if (section.front) return section.front.kind === 'hinged';
  if (section.split) return section.split.sections.some(hasOverlay);
  return (section.drawers ?? 0) > 0;
}
