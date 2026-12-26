export { BAND_THICKNESS, PRICE, SHEET_SIZE, SHEET_THICKNESS } from '@squarefoot/core';

/** Limits for typed values, in stored units, that only the screens use. */
export const PERCENT = { decimals: 2, min: 0, max: 100_00 };
export const SMALL_GAP = { min: 0, max: 100 };
/** Any side of a product, in mm. */
export const PRODUCT_SIZE = { min: 100, max: 6000 };
