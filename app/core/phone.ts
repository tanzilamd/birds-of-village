import { toBengaliDigits, toLatinDigits } from "./digits";
import type { Lang } from "./lang";

/**
 * Accepts the ways people write Bangladeshi mobile numbers (Bengali digits, +880, spaces, dashes)
 * and returns the 11-digit local form 01XXXXXXXXX, or null when it is not a mobile number.
 */
export function normalizePhone(input: string): string | null {
  let digits = toLatinDigits(input).replace(/\D/g, "");
  digits = digits.replace(/^(?:00)?880/, "0").replace(/^0{2,}/, "0");
  if (/^1[3-9]\d{8}$/.test(digits)) digits = `0${digits}`;
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

export function formatPhone(phone: string, lang: Lang = "bn"): string {
  const text = /^01\d{9}$/.test(phone) ? `${phone.slice(0, 5)}-${phone.slice(5)}` : phone;
  return lang === "bn" ? toBengaliDigits(text) : text;
}

/** 01712345678 becomes 8801712345678, the form WhatsApp and SMS links need. */
export const internationalPhone = (phone: string): string => (phone.startsWith("0") ? `88${phone}` : phone);

/** Hides the middle of a number: 01712345678 becomes 017****5678. */
export const maskPhone = (phone: string): string =>
  phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : "****";
