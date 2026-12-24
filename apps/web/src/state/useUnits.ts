import type { LengthUnit, Mm } from '@squarefoot/core';
import { createContext, useContext, useMemo } from 'react';
import { formatLength, formatWithUnit, UNIT_LABEL } from '@squarefoot/core';
import { useSettings } from './SettingsContext';

export interface Units {
  unit: LengthUnit;
  /** For a column heading or label: 'mm', 'ft'. */
  label: string;
  /** Only the number: '1200'. */
  size: (mm: Mm) => string;
  /** '1200 mm' */
  withUnit: (mm: Mm) => string;
  /** '1200 × 600' */
  sizes: (...mm: Mm[]) => string;
  /** '1200 × 600 mm' */
  sizesWithUnit: (...mm: Mm[]) => string;
  /** For messages from the core, which always gives sizes as '1200 × 600 mm'. */
  convert: (message: string) => string;
}

function unitsFor(unit: LengthUnit): Units {
  const size = (mm: Mm) => formatLength(mm, unit);
  const withUnit = (mm: Mm) => formatWithUnit(mm, unit);
  const sizes = (...mm: Mm[]) => mm.map(size).join(' × ');
  const sizesWithUnit = (...mm: Mm[]) => [...mm.slice(0, -1).map(size), withUnit(mm.at(-1)!)].join(' × ');
  return {
    unit, label: UNIT_LABEL[unit], size, withUnit, sizes, sizesWithUnit,
    convert: (message) => message.replace(/(-?\d+) × (-?\d+) mm/g, (_, a, b) => sizesWithUnit(Number(a), Number(b))),
  };
}

/** For a saved document, which keeps the unit it was made with. */
export const UnitContext = createContext<LengthUnit | null>(null);

/** Sizes in the unit chosen in Setup. It applies to every job, as it doesn't change what is made. */
export function useUnits(): Units {
  const { units } = useSettings().settings;
  const unit = useContext(UnitContext) ?? units;
  return useMemo(() => unitsFor(unit), [unit]);
}
