import type { LengthUnit, Mm } from '@squarefoot/core';

/** Sizes are stored in whole mm. These turn them into the chosen unit and back without a loss. */

const MM_PER_INCH = 25.4;
const MM_PER = { mm: 1, cm: 10, inch: MM_PER_INCH } as const;

/** The simplest number of inches for this mm: whole, then quarters, tenths and hundredths. */
function toInches(mm: Mm): number {
  const exact = mm / MM_PER_INCH;
  const isSame = (inches: number) => Math.round(inches * MM_PER_INCH) === mm;
  return [1, 4, 10].map((parts) => Math.round(exact * parts) / parts).find(isSame) ?? Math.round(exact * 100) / 100;
}

export const UNITS: { value: LengthUnit; label: string }[] = [
  { value: 'mm', label: 'mm' },
  { value: 'cm', label: 'cm' },
  { value: 'inch', label: 'Inches' },
  { value: 'feet', label: 'Feet and inches' },
];

/** After a number, or in a label: 'Width (in)'. */
export const UNIT_LABEL: Record<LengthUnit, string> = { mm: 'mm', cm: 'cm', inch: 'in', feet: 'ft' };

/** 1200 gives '1200', '120', '47.25' or 3' 11.25". */
export function formatLength(mm: Mm, unit: LengthUnit): string {
  if (mm < 0) return `-${formatLength(-mm, unit)}`;
  if (unit === 'mm' || unit === 'cm') return String(mm / MM_PER[unit]);
  const total = toInches(mm);
  if (unit === 'inch') return String(total);
  const feet = Math.floor(total / 12);
  // Without the noise of floats, such as 11.250000000000004
  const inches = Number((total - feet * 12).toFixed(2));
  return feet === 0 ? `${inches}"` : inches === 0 ? `${feet}'` : `${feet}' ${inches}"`;
}

/** '1,200 mm'. Feet and inches already have their marks. */
export const formatWithUnit = (mm: Mm, unit: LengthUnit) =>
  unit === 'feet' ? formatLength(mm, unit) : `${formatLength(mm, unit)} ${UNIT_LABEL[unit]}`;

/** '47', '47.25', '47 1/4' or '1/4'. */
function parseNumber(text: string): number | null {
  const match = /^(\d+(?:\.\d*)?|\.\d+)?(?:(?:^|\s+)(\d+)\/(\d+))?$/.exec(text.trim());
  if (!match || (!match[1] && !match[2]) || Number(match[3]) === 0) return null;
  return Number(match[1] ?? 0) + (match[2] ? Number(match[2]) / Number(match[3]) : 0);
}

/** null if it isn't a size. Rounded to whole mm. */
export function parseLength(input: string, unit: LengthUnit): Mm | null {
  const text = input.trim().replace(/,/g, '').replace(/[′’]/g, "'").replace(/[″”]|''/g, '"');
  if (text.startsWith('-')) {
    const size = parseLength(text.slice(1), unit);
    return size === null ? null : size === 0 ? 0 : -size;
  }
  if (unit === 'feet') {
    // 4 | 4' | 4' 6 | 4' 6" | 6"
    const match = /^(?:([^'"]+)'?(?=$)|([^'"]+)'\s*([^'"]+)"?|([^'"]+)")$/.exec(text);
    if (!match) return null;
    const feet = match[1] ?? match[2];
    const inches = match[3] ?? match[4];
    const [f, i] = [feet, inches].map((part) => (part === undefined ? 0 : parseNumber(part)));
    return f === null || i === null ? null : Math.round((f! * 12 + i!) * MM_PER_INCH);
  }
  const number = parseNumber(text.replace(unit === 'inch' ? /"$/ : /$^/, ''));
  if (number === null) return null;
  // Whole mm can't be cut any finer, so 0.5 mm is a slip.
  if (unit !== 'inch' && !Number.isInteger(Number((number * MM_PER[unit]).toFixed(6)))) return null;
  return Math.round(number * MM_PER[unit]);
}
