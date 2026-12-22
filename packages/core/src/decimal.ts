/**
 * Money, percentages and edge band thickness are stored as whole numbers of a small unit
 * (paise, hundredths of a percent, microns) but typed and shown as decimals.
 * These work on the digits, not on floats, so 0.29 becomes exactly 29.
 */

/** '3,200.50' with 2 decimals gives 320050. null if it isn't such a number. */
export function parseDecimal(text: string, decimals: number): number | null {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text.replace(/[,\s]/g, ''));
  if (!match) return null;
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (fraction.length > decimals) return null;
  const value = Number(match[1]! + fraction.padEnd(decimals, '0'));
  return Number.isSafeInteger(value) ? value : null;
}

/** 320050 with 2 decimals gives '3200.5'. */
export function formatDecimal(value: number, decimals: number): string {
  if (decimals === 0) return String(value);
  const digits = String(value).padStart(decimals + 1, '0');
  const fraction = digits.slice(-decimals).replace(/0+$/, '');
  return digits.slice(0, -decimals) + (fraction && `.${fraction}`);
}
