import type { LengthUnit } from '@squarefoot/core';
import { describe, expect, it } from 'vitest';
import { formatLength, formatWithUnit, parseLength } from '../src/units';

const UNITS: LengthUnit[] = ['mm', 'cm', 'inch', 'feet'];

describe('units', () => {
  it('shows sizes', () => {
    // 1200 / 25.4 = 47.244, and 47.25 is the same to the nearest mm
    expect(UNITS.map((u) => formatLength(1200, u))).toEqual(['1200', '120', '47.25', `3' 11.25"`]);
    expect([1219, 100, 0, -2].map((mm) => formatLength(mm, 'feet'))).toEqual(["4'", '3.94"', '0"', '-0.08"']);
    expect([formatWithUnit(595, 'cm'), formatWithUnit(305, 'feet')]).toEqual(['59.5 cm', "1'"]);
  });
  it('gives back exactly the same mm for every size', () => {
    for (const unit of UNITS) {
      for (let mm = -100; mm <= 6000; mm++) expect(parseLength(formatLength(mm, unit), unit)).toBe(mm);
    }
  });
  it('reads what is typed in a workshop', () => {
    expect(['48', '47 1/4', '1/4', '48"', '47.5'].map((t) => parseLength(t, 'inch'))).toEqual([1219, 1200, 6, 1219, 1207]);
    expect(['4', "4'", "4' 6", `4'6"`, `4’ 6 1/2”`, '6"', '6.5'].map((t) => parseLength(t, 'feet'))).toEqual([1219, 1219, 1372, 1372, 1384, 152, 1981]);
    expect([parseLength('1,200', 'mm'), parseLength('59.5', 'cm')]).toEqual([1200, 595]);
  });
  it('refuses anything else', () => {
    expect(['', 'abc', '12.5', '1/0', '4x'].map((t) => parseLength(t, 'mm'))).toEqual([null, null, null, null, null]);
    expect(["4'6'", '4 6', '"', "'"].map((t) => parseLength(t, 'feet'))).toEqual([null, null, null, null]);
    expect(parseLength('5.55', 'cm')).toBeNull();
  });
});
