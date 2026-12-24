import { describe, expect, it } from 'vitest';
import {
  cutSize,
} from '../src';
import { sampleSettings } from '../src/samples';
import { kitchen, panelsByKey, tvUnit, withRules } from './helpers';

const { edgeBands, rules } = sampleSettings;

describe('cut size', () => {
  it('takes 2 mm off all four edges of a door', () => {
    expect(cutSize(panelsByKey(kitchen).door!, edgeBands, rules)).toEqual({ length: 710, width: 291 });
  });

  it('rounds after deducting a single 0.8 mm front edge', () => {
    // 562 - 0.8 = 561.2
    expect(cutSize(panelsByKey(kitchen).side!, edgeBands, rules)).toEqual({ length: 720, width: 561 });
  });

  it('adds both bands before rounding', () => {
    // TV unit top: 1800 - 0.8 - 0.8 = 1798.4, 400 - 0.8 = 399.2
    expect(cutSize(panelsByKey(tvUnit).top!, edgeBands, rules)).toEqual({ length: 1798, width: 399 });
  });

  it('leaves panels without edge band alone', () => {
    expect(cutSize(panelsByKey(kitchen).back!, edgeBands, rules)).toEqual({ length: 708, width: 578 });
  });

  it('returns the finished size when deduction is off', () => {
    const off = withRules({ deductEdgeBand: false }).rules;
    expect(cutSize(panelsByKey(kitchen).door!, edgeBands, off)).toEqual({ length: 714, width: 295 });
  });
});
