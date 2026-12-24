import type { BasisPoints, Paise } from '@squarefoot/core';

export { amountInWords } from '@squarefoot/core';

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

/** The number on the document. From the second revision on, that is part of it. */
export const documentNumber = ({ number, revision }: { number: string; revision: number }) =>
  revision > 1 ? `${number} (revision ${revision})` : number;
