import { sampleSettings } from '@squarefoot/core/samples';
import { describe, expect, it } from 'vitest';
import { sameSetup } from '../src/state/sameSetup';

describe('sameSetup', () => {
  it('ignores dates, common sizes and the order of fields', () => {
    const { sizePresets, rules, ...rest } = sampleSettings;
    const other = {
      rules, ...rest, updatedAt: '2030-01-01T00:00:00.000Z',
      sizePresets: { ...sizePresets, tvUnit: { widths: [], heights: [], depths: [] } },
    };
    expect(sameSetup(sampleSettings, other)).toBe(true);
  });
  it('sees a changed price', () => {
    const [first, ...others] = sampleSettings.materials;
    expect(sameSetup(sampleSettings, { ...sampleSettings, materials: [{ ...first!, pricePerSheet: 1 }, ...others] })).toBe(false);
  });
});
