import type { Settings } from '@squarefoot/core';

/** The company's details are always today's. Presets only fill in sizes, the unit is only for typing and showing them, and dates change even when a value is changed back. */
const IGNORED = ['createdAt', 'updatedAt', 'sizePresets', 'units', 'company'];

/** Whether a job made with one would come out the same with the other. */
export function sameSetup(a: Settings, b: Settings): boolean {
  const text = (settings: Settings) =>
    JSON.stringify(settings, (key, value: unknown) => {
      if (IGNORED.includes(key)) return undefined;
      // The order of the fields can differ in data saved by an earlier version.
      return value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => (x < y ? -1 : 1)))
        : value;
    });
  return text(a) === text(b);
}
