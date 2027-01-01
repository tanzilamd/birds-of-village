import { toLatinDigits } from "./digits";

/** NFC makes ড়, ঢ় and য় compare equal however the keyboard produced them. */
export const cleanText = (value: string): string =>
  value.normalize("NFC").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

export const cleanLine = (value: string): string => cleanText(value).replace(/\s+/g, " ");

/**
 * Many Bengali letters sound alike and get mixed up in typing: পাখি or পাখী, হাঁড়ি or হাড়ি, ঘুঘু or ঘূঘু.
 * Search folds them together, in the stored text and in the typed words, so either spelling finds both.
 */
const SAME_SOUND: ReadonlyArray<readonly [RegExp, string]> = [
  [/[\u200B-\u200D\u2060\uFEFFঁঃ]/g, ""],
  [/[ডঢ]\u09BC/g, "র"],
  [/(?<!্)য(?!\u09BC)/g, "জ"],
  [/ী/g, "ি"], [/ূ/g, "ু"], [/ঈ/g, "ই"], [/ঊ/g, "উ"], [/[শষ]/g, "স"], [/ণ/g, "ন"], [/ঙ/g, "ং"], [/ৎ/g, "ত"],
];

/** The form in which text is searched. Raise SEARCH_VERSION in search.server.ts after changing this. */
export const toSearchText = (...values: Array<string | null | undefined>): string =>
  SAME_SOUND.reduce((text, [letters, sound]) => text.replace(letters, sound), toLatinDigits(cleanLine(values.filter(Boolean).join(" ")).toLowerCase()));

/** Splits a query into words. Each word must match, in any order. */
export function searchTerms(query: string): string[] {
  return toSearchText(query).split(" ").filter(Boolean).slice(0, 6);
}

const CONSONANTS: Record<string, string> = {
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "ng", চ: "ch", ছ: "chh", জ: "j", ঝ: "jh", ঞ: "n", ট: "t", ঠ: "th",
  ড: "d", ঢ: "dh", ণ: "n", ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n", প: "p", ফ: "f", ব: "b", ভ: "bh",
  ম: "m", য: "j", র: "r", ল: "l", শ: "sh", ষ: "sh", স: "s", হ: "h", "ড়": "r", "ঢ়": "rh", "য়": "y",
};
const VOWELS: Record<string, string> = {
  অ: "o", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u", ঋ: "ri", এ: "e", ঐ: "oi", ও: "o", ঔ: "ou",
};
const SIGNS: Record<string, string> = {
  "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
};
const MARKS: Record<string, string> = { "ৎ": "t", "ং": "ng", "ঃ": "h", "ঁ": "" };
const HASANTA = "্";

/** Good enough for readable web addresses. The owner can always edit the result. */
export function transliterate(value: string): string {
  const chars = [...cleanText(value).replace(/ড\u09BC/g, "\u09DC").replace(/ঢ\u09BC/g, "\u09DD").replace(/য\u09BC/g, "\u09DF")];
  const table: Record<string, string> = { ...CONSONANTS, "\u09DC": "r", "\u09DD": "rh", "\u09DF": "y" };
  let out = "";
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i]!;
    const next = chars[i + 1] ?? "";
    if (table[char] !== undefined) {
      out += table[char];
      if (table[next] !== undefined || MARKS[next] !== undefined) out += "o";
    } else if (VOWELS[char] !== undefined) out += VOWELS[char];
    else if (SIGNS[char] !== undefined) out += SIGNS[char];
    else if (MARKS[char] !== undefined) out += MARKS[char];
    else if (char !== HASANTA) out += char;
  }
  return out;
}

export function slugify(value: string): string {
  return transliterate(toLatinDigits(value))
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function truncate(value: string, max: number): string {
  const text = cleanLine(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
