import { expect, test } from 'vitest';
import { billMoneyText, cleanValue, fillTemplate, isLow, isToldStage, lowStockText, STAGES, TEMPLATES, type TemplateId } from '../src';

test('Meta can approve the texts', () => {
  for (const [id, { name, text, samples }] of Object.entries(TEMPLATES)) {
    expect(name).toMatch(/^[a-z_]+$/);
    // It refuses a text that starts or ends with something that changes.
    expect(text).not.toMatch(/^\{\{|\}\}[.!]?$/);
    const places = [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    expect(places).toEqual(samples.map((_, i) => i + 1));
    expect(fillTemplate(id as TemplateId, samples)).not.toContain('{');
  }
});

test('a value is one line, and never empty', () => {
  expect(cleanValue(' Meena\n  Shah\t ')).toBe('Meena Shah');
  expect(cleanValue('  ')).toBe('-');
  expect(cleanValue('x'.repeat(400))).toHaveLength(300);
});

test('low stock is below the number of the owner', () => {
  expect([isLow({ sheets: 4, warnBelow: 5 }), isLow({ sheets: 5, warnBelow: 5 }), isLow({ sheets: -1 })]).toEqual([true, false, false]);
  expect(lowStockText([{ name: 'Ply 18', sheets: 1 }, { name: 'MDF', sheets: -2 }])).toBe('Ply 18, 1 sheet left; MDF, none left');
  expect(lowStockText(Array.from({ length: 12 }, () => ({ name: 'Ply', sheets: 2 })))).toMatch(/; and 2 more$/);
});

test('an enquiry, a quotation and a lost job are never told', () => {
  expect(STAGES.filter(isToldStage)).toEqual(['confirmed', 'making', 'ready', 'delivered']);
  expect([billMoneyText(100_00, 100_00), billMoneyText(100_00, 40_00)]).toEqual(['paid in full', '₹60 is still to be paid']);
});
