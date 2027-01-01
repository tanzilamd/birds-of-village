import { z } from "zod";
import { isDistrict } from "./districts";
import { normalizePhone } from "./phone";
import { cleanLine, cleanText } from "./text";

/** Checkout rules. Messages are short codes, translated by the page into the customer's language. */
const text = (value: unknown) => (typeof value === "string" ? value : "");
const line = (code: string, min: number, max: number) => z.preprocess((value) => cleanLine(text(value)), z.string().min(min, code).max(max, "too_long"));

export const checkoutSchema = z.object({
  name: line("name", 2, 80),
  phone: z.preprocess((value) => normalizePhone(text(value)) ?? "", z.string().min(11, "phone")),
  district: z.preprocess(text, z.string().refine(isDistrict, "district")),
  area: line("too_long", 0, 80),
  address: z.preprocess((value) => cleanText(text(value)).replace(/\n+/g, ", "), z.string().min(8, "address").max(300, "too_long")),
  note: z.preprocess((value) => cleanText(text(value)), z.string().max(500, "too_long")),
  payment: z.preprocess(text, z.string().regex(/^[a-z0-9_]{2,30}$/, "payment")),
  sender: z.preprocess((value) => { const raw = cleanLine(text(value)); return raw === "" ? "" : (normalizePhone(raw) ?? "bad"); }, z.string().refine((value) => value !== "bad", "phone")),
  reference: line("too_long", 0, 40),
  key: z.preprocess(text, z.string().regex(/^[a-z0-9-]{16,64}$/i, "failed")),
  shown_total: z.preprocess((value) => (/^\d{1,9}$/.test(text(value)) ? Number(value) : null), z.number().int().nullable()),
});

export type CheckoutValues = z.output<typeof checkoutSchema>;
