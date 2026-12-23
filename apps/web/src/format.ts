import type { BasisPoints, Paise } from '@squarefoot/core';

/** 3107 gives '31.07%'. With both decimals, used and wastage always add up to 100. */
export const percent = (value: BasisPoints) => `${(value / 100).toFixed(2)}%`;

const amountFormat = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 12345678 gives '1,23,456.78'. */
export const amount = (paise: Paise) => amountFormat.format(paise / 100);
export const rupees = (paise: Paise) => (paise < 0 ? `-₹${amount(-paise)}` : `₹${amount(paise)}`);
/** For totals, which are always whole rupees. */
export const wholeRupees = (paise: Paise) => rupees(paise).replace(/\.00$/, '');

/** '2026-12-23' gives '23 December 2026', and short '23 Dec 2026'. */
export const longDate = (date: string, month: 'long' | 'short' = 'long') =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' });
/** A moment, by the clock in India. */
export const dateAndTime = (time: string) =>
  new Date(time).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const SCALES: [number, string][] = [[1_00_00_000, 'Crore'], [1_00_000, 'Lakh'], [1_000, 'Thousand'], [100, 'Hundred']];

/** Indian number words. '' for 0. */
function words(n: number): string {
  for (const [scale, name] of SCALES) {
    if (n >= scale) return `${words(Math.floor(n / scale))} ${name} ${words(n % scale)}`.trim();
  }
  if (n < 20) return ONES[n]!;
  return `${TENS[Math.floor(n / 10)]!} ${ONES[n % 10]!}`.trim();
}

/** 5294900 gives 'Rupees Fifty Two Thousand Nine Hundred Forty Nine Only'. */
export function amountInWords(paise: Paise): string {
  const whole = `Rupees ${words(Math.floor(paise / 100)) || 'Zero'}`;
  return paise % 100 === 0 ? `${whole} Only` : `${whole} and ${words(paise % 100)} Paise Only`;
}

/** The number on the document. From the second revision on, that is part of it. */
export const documentNumber = ({ number, revision }: { number: string; revision: number }) =>
  revision > 1 ? `${number} (revision ${revision})` : number;
