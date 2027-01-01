import { z } from "zod";
import { toLatinDigits } from "./digits";
import { fromDateInput } from "./dates";
import { normalizePhone } from "./phone";
import { cleanLine, cleanText, SLUG_PATTERN } from "./text";

/**
 * Shared building blocks for every form. All of them run on the server.
 * Admin forms use Bengali messages directly. Storefront forms use short codes such as "name_required"
 * that the page translates to the visitor's language.
 */

export type FieldErrors = Record<string, string>;

export type ParsedForm<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/** Fields named `something[]` are collected into arrays. For repeated plain fields the last one wins. */
export function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of form.entries()) {
    if (name.endsWith("[]")) {
      const key = name.slice(0, -2);
      ((out[key] ??= []) as unknown[]).push(value);
    } else out[name] = value;
  }
  return out;
}

export function parseForm<S extends z.ZodType>(schema: S, form: FormData): ParsedForm<z.output<S>> {
  const result = schema.safeParse(formToObject(form));
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".") || "_form";
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

/** Values to put back into a form after an error. Files and passwords are never echoed. */
export function formValues(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of form.entries()) {
    if (typeof value === "string" && !/password|token/i.test(name)) out[name] = value.slice(0, 5000);
  }
  return out;
}

const asString = (value: unknown): string => (typeof value === "string" ? value : "");

export const line = (label: string, options: { min?: number; max?: number } = {}) => {
  const { min = 1, max = 200 } = options;
  return z.preprocess(
    (value) => cleanLine(asString(value)),
    z.string().min(min, min <= 1 ? `${label} লিখুন` : `${label} অন্তত ${min} অক্ষরের হতে হবে`).max(max, `${label} খুব বড়, সর্বোচ্চ ${max} অক্ষর`),
  );
};

export const optionalLine = (label: string, max = 200) =>
  z.preprocess((value) => cleanLine(asString(value)), z.string().max(max, `${label} খুব বড়, সর্বোচ্চ ${max} অক্ষর`));

export const optionalText = (label: string, max = 20000) =>
  z.preprocess((value) => cleanText(asString(value)), z.string().max(max, `${label} খুব বড়, সর্বোচ্চ ${max} অক্ষর`));

/** Checkbox: present means yes. */
export const checkbox = z.preprocess((value) => value === "on" || value === "1" || value === "true" || value === true, z.boolean());

const digitsOnly = (value: unknown): string => toLatinDigits(asString(value)).replace(/[,\s৳]/g, "");

export const wholeNumber = (label: string, options: { min?: number; max?: number } = {}) => {
  const { min = 0, max = 10_000_000 } = options;
  return z.preprocess(
    (value) => {
      const text = digitsOnly(value);
      return /^-?\d+$/.test(text) ? Number(text) : text === "" ? undefined : Number.NaN;
    },
    z
      .number({ error: `${label} সংখ্যায় লিখুন` })
      .int(`${label} পূর্ণ সংখ্যা হতে হবে`)
      .min(min, `${label} ${min}-এর কম হতে পারবে না`)
      .max(max, `${label} খুব বড়`),
  );
};

export const optionalNumber = (label: string, options: { min?: number; max?: number } = {}) => {
  const inner = wholeNumber(label, options);
  return z.preprocess((value) => (digitsOnly(value) === "" ? null : value), z.union([z.null(), inner]));
};

export const recordId = (label: string) => wholeNumber(label, { min: 1, max: Number.MAX_SAFE_INTEGER });
export const optionalId = z.preprocess((value) => (/^\d+$/.test(asString(value)) ? Number(value) : null), z.number().int().positive().nullable());
export const idList = z.preprocess(
  (value) => (Array.isArray(value) ? value : value == null || value === "" ? [] : [value]).map(Number),
  z.array(z.number().int().positive()).max(200),
);

export const slugField = z.preprocess(
  (value) => asString(value).trim().toLowerCase(),
  z.string().max(80, "ওয়েব ঠিকানা সর্বোচ্চ ৮০ অক্ষর").refine((value) => value === "" || SLUG_PATTERN.test(value), "ওয়েব ঠিকানায় শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও ড্যাশ (-) দিন"),
);

export const optionalPhone = z.preprocess(
  (value) => (asString(value).trim() === "" ? "" : (normalizePhone(asString(value)) ?? "invalid")),
  z.string().refine((value) => value !== "invalid", "সঠিক মোবাইল নম্বর লিখুন, যেমন 01712345678"),
);

export const optionalUrl = (label: string) =>
  z.preprocess(
    (value) => asString(value).trim(),
    z.string().max(500).refine((value) => value === "" || /^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/i.test(value), `${label} https:// দিয়ে শুরু করুন`),
  );

/** A link inside the site ("/shop") or a full https address. */
export const linkField = (label: string) =>
  z.preprocess(
    (value) => asString(value).trim(),
    z.string().max(500).refine((value) => value === "" || /^\/(?![/\\])\S*$/.test(value) || /^https?:\/\/[^\s<>"]+$/i.test(value), `${label} / অথবা https:// দিয়ে শুরু করুন`),
  );

export const optionalDate = z.preprocess(
  (value) => (asString(value).trim() === "" ? null : (fromDateInput(asString(value).trim()) ?? Number.NaN)),
  z.union([z.null(), z.number({ error: "সঠিক তারিখ দিন" })]),
);

export const mediaId = z.preprocess(
  (value) => (asString(value).trim() === "" ? null : asString(value).trim()),
  z.string().regex(/^[a-z0-9]{16}$/, "ছবিটি পাওয়া যায়নি").nullable(),
);

export const email = z.preprocess((value) => asString(value).trim().toLowerCase(), z.string().max(200).pipe(z.email("সঠিক ইমেইল লিখুন")));

export const newPassword = z
  .string({ error: "পাসওয়ার্ড লিখুন" })
  .min(10, "পাসওয়ার্ড অন্তত ১০ অক্ষরের হতে হবে")
  .max(200, "পাসওয়ার্ড খুব বড়")
  .refine((value) => new Set(value).size >= 5, "একই অক্ষর বারবার নয়, একটু কঠিন পাসওয়ার্ড দিন");

/** Page number from the address bar, kept inside sensible limits. */
export const pageNumber = (url: URL): number => Math.min(5000, Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1));

/** For lists that a form sends as one JSON text, such as a product's sizes. */
export const jsonList = <S extends z.ZodType>(item: S, max: number) =>
  z.preprocess((value) => {
    try {
      return JSON.parse(asString(value) || "[]") as unknown;
    } catch {
      return null;
    }
  }, z.array(item).max(max));
