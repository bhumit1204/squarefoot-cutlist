import { expect, test } from 'vitest';
import {
  attentionFor, billMessage, isUpiId, nextStage, reminderMessage, stageOf, startSettings, upiLink, whatsAppLink, whatsAppNumber,
} from '../src';

const nothing = { quotedOn: null, isOrdered: false, isCut: false };
const company = { ...startSettings.company, name: 'SquareFoot', upiId: 'sqft@okbank' };

test('a job moves on by itself, and never back', () => {
  expect(stageOf(undefined, nothing)).toBe('enquiry');
  expect(stageOf(undefined, { ...nothing, quotedOn: '2026-12-01' })).toBe('quoted');
  expect(stageOf('confirmed', { ...nothing, quotedOn: '2026-12-01' })).toBe('confirmed');
  expect(stageOf('quoted', { ...nothing, isOrdered: true })).toBe('confirmed');
  expect(stageOf('confirmed', { ...nothing, isCut: true })).toBe('making');
  expect(stageOf('lost', { ...nothing, quotedOn: '2026-12-01' })).toBe('lost');
  expect([nextStage('enquiry'), nextStage('ready'), nextStage('delivered'), nextStage('lost')]).toEqual(['quoted', 'delivered', null, null]);
});

test('late jobs and quotations without an answer ask for attention', () => {
  const at = (stage: 'quoted' | 'making' | 'delivered', dueOn: string | null, quotedOn = '2026-12-20') => attentionFor({ stage, dueOn, quotedOn }, '2026-12-25');
  expect(at('making', '2026-12-24')).toEqual({ kind: 'late', days: 1 });
  expect(at('making', '2026-12-25')).toEqual({ kind: 'soon', days: 0 });
  expect(at('making', '2026-12-28')).toEqual({ kind: 'soon', days: 3 });
  expect(at('making', '2026-12-29')).toBeNull();
  expect(at('delivered', '2026-12-01')).toBeNull();
  expect(at('quoted', null)).toEqual({ kind: 'followUp', days: 5 });
  expect(at('quoted', null, '2026-12-23')).toBeNull();
});

test('phone numbers as people write them', () => {
  for (const phone of ['9822012345', '098220 12345', '+91 98220-12345', '919822012345', '98220 12345 / 98220 54321', '0091 9822012345']) {
    expect(whatsAppNumber(phone), phone).toBe('919822012345');
  }
  expect(whatsAppNumber('+971 50 123 4567')).toBe('971501234567');
  for (const phone of ['', '12345', '020 2612 3456', 'none']) expect(whatsAppNumber(phone), phone).toBeNull();
  expect(whatsAppLink('9822012345', 'A & B: ₹5')).toBe('https://wa.me/919822012345?text=A%20%26%20B%3A%20%E2%82%B95');
});

test('messages have the amount, and say how to pay only when it is due', () => {
  expect(reminderMessage('Asha', 'SFI/1', 1234567_00, company)).toContain('₹12,34,567 is still to be paid on bill SFI/1.\nYou can pay by UPI to sqft@okbank.');
  expect(billMessage('Asha', 'SFI/1', 100_00, 0, company)).not.toContain('UPI');
  expect(billMessage('', 'SFI/1', 100_50, 100_50, { ...company, upiId: '' })).toBe('Hello,\nHere is your bill SFI/1 for ₹100.50.\n\nSquareFoot');
});

test('the UPI code has the exact amount', () => {
  expect(upiLink({ upiId: 'sqft@okbank', name: 'A & B', amount: 1234_50, note: 'Bill SFI/26-27/0001' }))
    .toBe('upi://pay?pa=sqft@okbank&pn=A%20%26%20B&am=1234.50&cu=INR&tn=Bill%20SFI-26-27-0001');
  expect([isUpiId('sqft@okbank'), isUpiId(' 98220@ybl '), isUpiId('asha@gmail.com'), isUpiId('')]).toEqual([true, true, false, false]);
});
