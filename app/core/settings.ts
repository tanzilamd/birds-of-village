import { z } from "zod";

/**
 * Every owner-editable setting with its safe default. Each group is one JSON row in the settings table.
 * Unknown contact details stay empty on purpose: the site hides empty details instead of guessing.
 */
const text = (fallback = "") => z.string().catch(fallback).default(fallback);
const flag = (fallback: boolean) => z.boolean().catch(fallback).default(fallback);
const amount = (fallback: number) => z.number().int().min(0).catch(fallback).default(fallback);
const media = z.string().nullable().catch(null).default(null);

export const SETTINGS = {
  store: z.object({
    name: text("Birds of Village"),
    taglineBn: text("প্রয়োজন যতটুকু, কিনুন ততটুকু"),
    taglineEn: text("Buy only as much as you need"),
    logoId: media,
  }),
  contact: z.object({
    phone: text(),
    whatsapp: text(),
    email: text(),
    addressBn: text(),
    addressEn: text(),
    hoursBn: text(),
    hoursEn: text(),
  }),
  social: z.object({ youtube: text(), facebook: text(), messenger: text(), instagram: text(), tiktok: text() }),
  checkout: z.object({
    isOpen: flag(true),
    minOrder: amount(0),
    maxQtyPerItem: z.number().int().min(1).max(99).catch(20).default(20),
    noteBn: text(),
    noteEn: text(),
  }),
  language: z.object({ englishEnabled: flag(true) }),
  reviews: z.object({ enabled: flag(true) }),
  seo: z.object({
    titleBn: text("Birds of Village | পাখির খাবার, ব্রিডিং সামগ্রী ও পরিচর্যা"),
    titleEn: text("Birds of Village | Bird food, breeding supplies and care guides"),
    descriptionBn: text("বাজরিগার, ককাটেল, লাভবার্ড, ফিঞ্চ, ঘুঘু ও টিয়া পাখির খাবার, ব্রিডিং সামগ্রী এবং বাংলায় পাখি পালনের গাইড ও ভিডিও।"),
    descriptionEn: text("Food and breeding supplies for budgerigars, cockatiels, lovebirds, finches, doves and parakeets, with bird-care guides and videos."),
    imageId: media,
  }),
  maintenance: z.object({
    enabled: flag(false),
    messageBn: text("ওয়েবসাইটে কাজ চলছে। একটু পরে আবার আসুন।"),
    messageEn: text("We are working on the website. Please come back in a little while."),
  }),
  notifications: z.object({
    telegramEnabled: flag(false),
    includeCustomerDetails: flag(false),
    newOrder: flag(true),
    paymentSubmitted: flag(true),
    statusChange: flag(false),
    lowStock: flag(true),
    newReview: flag(true),
    dailySummary: flag(false),
  }),
  youtube: z.object({ channelId: text(), autoSync: flag(false), autoPublish: flag(false) }),
} as const;

export type SettingsGroup = keyof typeof SETTINGS;
export type Settings = { [K in SettingsGroup]: z.output<(typeof SETTINGS)[K]> };
export const SETTINGS_GROUPS = Object.keys(SETTINGS) as SettingsGroup[];

/** Damaged or missing values fall back to defaults one field at a time, so a bad row cannot take the site down. */
export function parseSettings(rows: Array<{ key: string; value: string }>): Settings {
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const out: Record<string, unknown> = {};
  for (const group of SETTINGS_GROUPS) {
    let raw: unknown = {};
    try {
      raw = JSON.parse(stored.get(group) ?? "{}");
    } catch {
      raw = {};
    }
    const parsed = SETTINGS[group].safeParse(raw && typeof raw === "object" ? raw : {});
    out[group] = parsed.success ? parsed.data : SETTINGS[group].parse({});
  }
  return out as Settings;
}
