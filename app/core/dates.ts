import { toBengaliDigits } from "./digits";
import type { Lang } from "./lang";

/** Bangladesh is UTC+6 all year, so a fixed offset is exact and avoids server/browser differences. */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

const MONTHS: Record<Lang, readonly string[]> = {
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

function parts(ms: number) {
  const date = new Date(ms + DHAKA_OFFSET_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

export function formatDate(ms: number, lang: Lang = "bn"): string {
  const { year, month, day } = parts(ms);
  const text = `${day} ${MONTHS[lang][month]} ${year}`;
  return lang === "bn" ? toBengaliDigits(text) : text;
}

/** Bengali clock words: ভোর, সকাল, দুপুর, বিকাল, সন্ধ্যা, রাত. */
function bengaliPeriod(hour: number): string {
  if (hour >= 4 && hour < 6) return "ভোর";
  if (hour >= 6 && hour < 12) return "সকাল";
  if (hour >= 12 && hour < 15) return "দুপুর";
  if (hour >= 15 && hour < 18) return "বিকাল";
  if (hour >= 18 && hour < 20) return "সন্ধ্যা";
  return "রাত";
}

export function formatTime(ms: number, lang: Lang = "bn"): string {
  const { hour, minute } = parts(ms);
  const clock = `${hour % 12 || 12}:${pad(minute)}`;
  return lang === "bn" ? `${bengaliPeriod(hour)} ${toBengaliDigits(clock)}` : `${clock} ${hour < 12 ? "am" : "pm"}`;
}

export const formatDateTime = (ms: number, lang: Lang = "bn"): string => `${formatDate(ms, lang)}, ${formatTime(ms, lang)}`;

/** Start of the Dhaka calendar day that contains `ms`. */
export const dhakaDayStart = (ms: number): number =>
  Math.floor((ms + DHAKA_OFFSET_MS) / DAY_MS) * DAY_MS - DHAKA_OFFSET_MS;

/** Calendar day number in Dhaka. Matches the SQL expression (ms + 21600000) / 86400000. */
export const dhakaDayNumber = (ms: number): number => Math.floor((ms + DHAKA_OFFSET_MS) / DAY_MS);

export const dayNumberStart = (day: number): number => day * DAY_MS - DHAKA_OFFSET_MS;

export function dhakaMonthStart(ms: number): number {
  const { year, month } = parts(ms);
  return Date.UTC(year, month, 1) - DHAKA_OFFSET_MS;
}

/** YYYY-MM-DD in Dhaka time, as used by <input type="date">. */
export function toDateInput(ms: number | null | undefined): string {
  if (ms == null) return "";
  const { year, month, day } = parts(ms);
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Parses YYYY-MM-DD as the start of that day in Dhaka. */
export function fromDateInput(value: string | null | undefined): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return utc - DHAKA_OFFSET_MS;
}

/** YYYY-MM-DD HH:mm in Dhaka time, for CSV exports. */
export function toExportDateTime(ms: number | null | undefined): string {
  if (ms == null) return "";
  const { hour, minute } = parts(ms);
  return `${toDateInput(ms)} ${pad(hour)}:${pad(minute)}`;
}

export const toIso = (ms: number): string => new Date(ms).toISOString();
