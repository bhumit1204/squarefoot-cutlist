import type { BasisPoints } from '@squarefoot/core';

/** 3107 gives '31.07%'. With both decimals, used and wastage always add up to 100. */
export const percent = (value: BasisPoints) => `${(value / 100).toFixed(2)}%`;
