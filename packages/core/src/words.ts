import type { Paise } from './types';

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
