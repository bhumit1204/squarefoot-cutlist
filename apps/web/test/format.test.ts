import { describe, expect, it } from 'vitest';
import { amount, amountInWords, percent, rupees } from '../src/format';

describe('amountInWords', () => {
  it.each([
    [0, 'Rupees Zero Only'],
    [100, 'Rupees One Only'],
    [19_00, 'Rupees Nineteen Only'],
    [40_00, 'Rupees Forty Only'],
    [1_05_00, 'Rupees One Hundred Five Only'],
    [52_949_00, 'Rupees Fifty Two Thousand Nine Hundred Forty Nine Only'],
    [1_00_000_00, 'Rupees One Lakh Only'],
    [12_34_567_00, 'Rupees Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Only'],
    [1_00_00_001_00, 'Rupees One Crore One Only'],
    [125_00_00_000_00, 'Rupees One Hundred Twenty Five Crore Only'],
    [10_50, 'Rupees Ten and Fifty Paise Only'],
  ])('%i paise', (paise, text) => expect(amountInWords(paise)).toBe(text));
});

it('groups digits the Indian way', () => {
  expect(amount(1_23_456_78)).toBe('1,23,456.78');
  expect(rupees(-40)).toBe('-₹0.40');
  expect(percent(3107)).toBe('31.07%');
});
