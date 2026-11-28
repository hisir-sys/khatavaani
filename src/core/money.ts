/** Money is stored as integer paise so balances are exact. */

/** 123456 paise -> "₹1,234.56"; whole rupees drop the decimals: "₹1,23,456". */
export function formatINR(paise: number, opts: { sign?: boolean } = {}): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const p = abs % 100;
  const body = groupIndian(String(rupees)) + (p ? '.' + String(p).padStart(2, '0') : '');
  const sign = neg ? '−' : opts.sign && paise > 0 ? '+' : '';
  return `${sign}₹${body}`;
}

/** Indian digit grouping: 1234567 -> "12,34,567". */
export function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return parts.join(',') + ',' + last3;
}

/** For speech: "1500" or "240.50" (no grouping, no symbol). */
export function speakRupees(paise: number): string {
  const abs = Math.abs(Math.round(paise));
  const r = Math.floor(abs / 100);
  const p = abs % 100;
  return p ? `${r}.${String(p).padStart(2, '0')}` : String(r);
}

export const rupeesToPaise = (rupees: number): number => Math.round(rupees * 100);
