import type { Lang } from "./lang";

const BENGALI = "০১২৩৪৫৬৭৮৯";

export const toBengaliDigits = (value: string | number): string =>
  String(value).replace(/\d/g, (digit) => BENGALI[Number(digit)]!);

/** Customers often type Bengali numerals. Everything the server stores uses 0-9. */
export const toLatinDigits = (value: string): string =>
  value.replace(/[০-৯]/g, (digit) => String(BENGALI.indexOf(digit)));

/** South Asian grouping: 1234567 becomes 12,34,567. */
export function groupDigits(value: number): string {
  const digits = Math.abs(Math.trunc(value)).toString();
  const tail = digits.slice(-3);
  const head = digits.slice(0, -3);
  const grouped = head ? `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${tail}` : tail;
  return value < 0 ? `-${grouped}` : grouped;
}

export function formatNumber(value: number, lang: Lang = "bn"): string {
  const grouped = groupDigits(value);
  return lang === "bn" ? toBengaliDigits(grouped) : grouped;
}

/** Whole Taka only. The store never uses fractions. */
export function formatTaka(value: number, lang: Lang = "bn"): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}৳${formatNumber(Math.abs(value), lang)}`;
}

export function formatPercent(value: number, lang: Lang = "bn"): string {
  const rounded = String(Math.round(value));
  return `${lang === "bn" ? toBengaliDigits(rounded) : rounded}%`;
}
