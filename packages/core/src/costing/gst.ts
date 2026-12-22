import type { BasisPoints, GstSplit, Paise } from '../types';

/** CGST + SGST if both are in the same state, IGST if not. */
export function splitGst(
  taxable: Paise, rate: BasisPoints, sellerState: string, buyerState: string,
): GstSplit {
  // Without this check, a missing state would silently be billed as another state.
  if (!sellerState || !buyerState) throw new Error('Company and customer both need a state for GST');

  if (sellerState === buyerState) {
    // Each half is rounded by itself, so the two are always equal.
    const half = Math.round((taxable * rate) / 20_000);
    return { kind: 'sameState', cgst: half, sgst: half, igst: 0, total: 2 * half };
  }
  const igst = Math.round((taxable * rate) / 10_000);
  return { kind: 'otherState', cgst: 0, sgst: 0, igst, total: igst };
}
