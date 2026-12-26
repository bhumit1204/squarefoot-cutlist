import { gstinProblem } from './gstin';
import type { Company } from './types';

/** The date in India as '2026-12-23', whatever the clock of the computer is set to. */
export function indianDate(now: Date): string {
  const OFFSET_MS = 5.5 * 60 * 60 * 1000;
  return new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** '2026-12-23' gives '26-27'. The financial year starts on 1 April. */
export function financialYear(date: string): string {
  const [year, month] = date.split('-').map(Number) as [number, number];
  const start = month >= 4 ? year : year - 1;
  const two = (n: number) => String(n % 100).padStart(2, '0');
  return `${two(start)}-${two(start + 1)}`;
}

/** 'SFI', '26-27', 7 gives 'SFI/26-27/0007'. */
export const formatNumber = (prefix: string, year: string, number: number): string =>
  `${prefix}/${year}/${String(number).padStart(4, '0')}`;

/** @param last the last number used in this year, or 0 */
export const nextNumber = (last: number, year: string, start: Company['billStart']): number =>
  Math.max(last + 1, start.year === year ? start.number : 1);

const texts = (problems: (string | false | null)[]) => problems.filter((problem) => typeof problem === 'string');

/** What is missing about who the company is. */
export function identityProblems(company: Company): string[] {
  const gstin = gstinProblem(company.gstin, company.stateCode);
  return texts([
    !company.gstin ? 'Enter the company’s GSTIN' : gstin && `GSTIN: ${gstin}`,
    !company.address.trim() && 'Enter the company’s address',
  ]);
}

/** What is missing for the numbers and codes on a bill. */
export function billProblems(company: Company): string[] {
  return texts([
    // 4, 6 or 8 digits, depending on turnover
    !/^(\d{4}|\d{6}|\d{8})$/.test(company.hsn) && 'Enter the HSN code, with 4, 6 or 8 digits',
    // A bill number can have 16 characters at most: 5 + '/26-27/0001'
    !/^[A-Z0-9-]{1,5}$/.test(company.billPrefix) && 'Bill numbers need a start of 1 to 5 capital letters or digits',
  ]);
}

/** What a tax invoice needs and the company details don't have yet. */
export const companyProblems = (company: Company): string[] => [...identityProblems(company), ...billProblems(company)];
