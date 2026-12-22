/** Limits for typed values, in stored units. They catch slips such as an extra zero. */
export const PRICE = { decimals: 2, min: 1, max: 10_00_000_00 }; // ₹0.01 to ₹10 lakh
export const PERCENT = { decimals: 2, min: 0, max: 100_00 };
export const SHEET_SIZE = { min: 100, max: 10_000 };
export const SHEET_THICKNESS = { min: 1, max: 100 };
export const BAND_THICKNESS = { decimals: 3, min: 1, max: 10_000 }; // microns shown as mm
export const SMALL_GAP = { min: 0, max: 100 };
/** Any side of a product, in mm. */
export const PRODUCT_SIZE = { min: 100, max: 6000 };
