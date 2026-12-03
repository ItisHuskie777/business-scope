// Number and date formatting. One place, so every figure on the site reads the same way.

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const num = (n: number): string => int.format(Math.round(n));
export const usd = (n: number): string => `$${int.format(Math.round(n))}`;
/** 12,345 -> "12,300"; keeps two or three significant digits for readable sentences. */
export function about(n: number): string {
  const a = Math.abs(n);
  const step = a >= 100_000 ? 1000 : a >= 10_000 ? 500 : a >= 1000 ? 100 : a >= 100 ? 10 : 1;
  return int.format(Math.round(n / step) * step);
}
export const short = (n: number): string => (Math.abs(n) >= 10_000 ? compact.format(n) : int.format(n));

/** 0.183 -> "18%". Always unsigned; say the direction in words. */
export const pct = (fraction: number): string => `${Math.round(Math.abs(fraction) * 100)}%`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-09" -> "Sep 2026" */
export function monthLabel(ym: string, long = false): string {
  const [y, m] = ym.split('-');
  const name = (long ? MONTHS_LONG : MONTHS)[Number(m) - 1];
  return name ? `${name} ${y}` : ym;
}
export const monthShort = (ym: string): string => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

/** "2026-10-09" -> "Oct 9, 2026" */
export function dateLabel(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const name = MONTHS[(m ?? 1) - 1];
  return name && y && d ? `${name} ${d}, ${y}` : iso;
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
