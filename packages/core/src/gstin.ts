import { GST_STATES } from './gstStates';

const CHARACTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The last character of a GSTIN, worked out from the 14 before it. */
function checkCharacter(first14: string): string {
  const sum = [...first14].reduce((total, char, i) => {
    const product = CHARACTERS.indexOf(char) * (i % 2 === 0 ? 1 : 2);
    return total + Math.floor(product / 36) + (product % 36);
  }, 0);
  return CHARACTERS[(36 - (sum % 36)) % 36]!;
}

/** What is wrong with a GSTIN, or null. Finds typing mistakes, not whether it is registered. */
export function gstinProblem(gstin: string, stateCode?: string): string | null {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return 'A GSTIN has 15 characters, such as 27ABCDE1234F1Z5';
  if (!GST_STATES.some((s) => s.code === gstin.slice(0, 2))) return 'The first two digits aren’t a state';
  if (checkCharacter(gstin.slice(0, 14)) !== gstin[14]) return 'There is a typing mistake in this GSTIN';
  if (stateCode && gstin.slice(0, 2) !== stateCode) return 'This GSTIN is for another state';
  return null;
}
