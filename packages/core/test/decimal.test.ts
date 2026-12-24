import { describe, expect, it } from 'vitest';
import {
  GST_STATES, formatDecimal, parseDecimal,
} from '../src';
import { sampleSettings } from '../src/samples';

describe('decimals', () => {
  it.each([
    ['3200', 2, 320000], ['3,200.50', 2, 320050], ['0.29', 2, 29], ['18.', 2, 1800],
    ['0.8', 3, 800], ['2.000', 0, 2], ['0', 2, 0], ['-5', 0, -5], ['-0.5', 2, -50], ['-0', 0, 0],
  ])('reads %s with %i decimals as %i', (text, decimals, value) => {
    expect(parseDecimal(text, decimals)).toBe(value);
  });

  it.each([['', 2], ['abc', 2], ['-', 2], ['5-', 2], ['1.234', 2], ['2.5', 0], ['1.2.3', 2], ['.5', 2], ['1e3', 0], ['99999999999999999', 0]])(
    'rejects "%s" with %i decimals',
    (text, decimals) => expect(parseDecimal(text, decimals)).toBeNull(),
  );

  it.each([[320000, 2, '3200'], [12050, 2, '120.5'], [5, 2, '0.05'], [800, 3, '0.8'], [0, 2, '0'], [-50, 2, '-0.5'], [-2, 0, '-2'], [100, 0, '100']])(
    'shows %i with %i decimals as %s',
    (value, decimals, text) => expect(formatDecimal(value, decimals)).toBe(text),
  );

  it('reads back everything it shows', () => {
    for (let value = 0; value < 5000; value++) {
      expect(parseDecimal(formatDecimal(value, 2), 2)).toBe(value);
    }
  });
});

describe('GST states', () => {
  it('has unique two-digit codes, including the sample one', () => {
    const codes = GST_STATES.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((c) => /^\d\d$/.test(c))).toBe(true);
    expect(codes).toContain(sampleSettings.company.stateCode);
  });
});
