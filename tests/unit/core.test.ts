import { describe, expect, it } from "vitest";
import { cartCount, parseCart, serializeCart, upsertLine } from "~/core/cart";
import { csvRecords, parseCsv, toCsv } from "~/core/csv";
import { dayNumberStart, dhakaDayNumber, dhakaDayStart, dhakaMonthStart, formatDate, formatDateTime, formatTime, fromDateInput, toDateInput, toExportDateTime } from "~/core/dates";
import { formatNumber, formatPercent, formatTaka, groupDigits, toBengaliDigits, toLatinDigits } from "~/core/digits";
import { DISTRICT_CODES, districtName, isDistrict } from "~/core/districts";
import { readImageInfo } from "~/core/image-header";
import { localPath, pick, stripLang } from "~/core/lang";
import { fillTemplate } from "~/core/message-templates";
import { canMove, nextStep, ORDER_STATUSES, TRANSITIONS } from "~/core/order-status";
import { AREAS, can, ROLE_AREAS } from "~/core/permissions";
import { formatPhone, internationalPhone, maskPhone, normalizePhone } from "~/core/phone";
import { parseSettings } from "~/core/settings";
import { searchTerms, slugify, toSearchText, truncate } from "~/core/text";
import { checkbox, formToObject, idList, line, linkField, optionalDate, optionalNumber, optionalUrl, parseForm, slugField, wholeNumber } from "~/core/validation";
import { parseYouTubeId } from "~/core/youtube";
import { z } from "zod";

describe("numbers and money", () => {
  it("groups the South Asian way", () => {
    expect(groupDigits(0)).toBe("0");
    expect(groupDigits(999)).toBe("999");
    expect(groupDigits(1000)).toBe("1,000");
    expect(groupDigits(123456)).toBe("1,23,456");
    expect(groupDigits(12345678)).toBe("1,23,45,678");
    expect(groupDigits(-1500)).toBe("-1,500");
  });
  it("formats Taka in both languages", () => {
    expect(formatTaka(1250, "bn")).toBe("৳১,২৫০");
    expect(formatTaka(1250, "en")).toBe("৳1,250");
    expect(formatTaka(-60, "en")).toBe("-৳60");
    expect(formatNumber(7, "bn")).toBe("৭");
    expect(formatPercent(12.6, "bn")).toBe("১৩%");
  });
  it("converts digits both ways", () => {
    expect(toBengaliDigits("2027")).toBe("২০২৭");
    expect(toLatinDigits("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
  });
});

describe("Dhaka dates", () => {
  const newYear = Date.UTC(2026, 11, 31, 18, 24); // 1 January 2027, 12:24 am in Dhaka
  it("uses Bangladesh time, not UTC", () => {
    expect(formatDate(newYear, "bn")).toBe("১ জানুয়ারি ২০২৭");
    expect(formatDate(newYear, "en")).toBe("1 January 2027");
    expect(formatTime(newYear, "bn")).toBe("রাত ১২:২৪");
    expect(formatDateTime(newYear, "en")).toBe("1 January 2027, 12:24 am");
    expect(toDateInput(newYear)).toBe("2027-01-01");
    expect(toExportDateTime(newYear)).toBe("2027-01-01 00:24");
  });
  it("finds day and month boundaries", () => {
    expect(dhakaDayStart(newYear)).toBe(Date.UTC(2026, 11, 31, 18, 0));
    expect(dhakaMonthStart(newYear)).toBe(Date.UTC(2026, 11, 31, 18, 0));
    expect(dhakaDayNumber(newYear)).toBe(dhakaDayNumber(newYear - 24 * 60 * 1000));
    expect(dhakaDayNumber(newYear - 25 * 60 * 1000)).toBe(dhakaDayNumber(newYear) - 1);
    expect(dayNumberStart(dhakaDayNumber(newYear))).toBe(dhakaDayStart(newYear));
  });
  it("round-trips date inputs and rejects impossible dates", () => {
    expect(toDateInput(fromDateInput("2027-02-28"))).toBe("2027-02-28");
    expect(fromDateInput("2027-02-30")).toBeNull();
    expect(fromDateInput("28/02/2027")).toBeNull();
    expect(fromDateInput("")).toBeNull();
  });
});

describe("Bangladeshi phone numbers", () => {
  it.each([
    ["01712345678", "01712345678"], ["০১৭১২৩৪৫৬৭৮", "01712345678"], ["+880 1712-345678", "01712345678"],
    ["8801712345678", "01712345678"], ["008801712345678", "01712345678"], ["1712345678", "01712345678"], ["01712 345 678", "01712345678"],
  ])("accepts %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));
  it.each(["", "0171234567", "017123456789", "01212345678", "02-9876543", "abc", "+91 9876543210"])("rejects %s", (input) => expect(normalizePhone(input)).toBeNull());
  it("formats, masks and internationalises", () => {
    expect(formatPhone("01712345678", "bn")).toBe("০১৭১২-৩৪৫৬৭৮");
    expect(maskPhone("01712345678")).toBe("017****5678");
    expect(internationalPhone("01712345678")).toBe("8801712345678");
  });
});

describe("text", () => {
  it("makes readable slugs from Bengali and English", () => {
    expect(slugify("Budgie Mix 500g")).toBe("budgie-mix-500g");
    expect(slugify("লাভবার্ড খাবার ১ কেজি")).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(slugify("খাবার")).toBe("khabar");
    expect(slugify("  !!  ")).toBe("");
    expect(slugify("গুঁড়া")).toBe(slugify("গুঁড়া".normalize("NFD")));
  });
  it("matches the same word typed with different code points", () => {
    expect(toSearchText("হাঁড়ি")).toBe(toSearchText("হাঁ\u09DCি"));
    expect(searchTerms("  বাজরিগার   খাবার ৫০০ ")).toEqual(["বাজরিগার", "খাবার", "500"]);
  });
  it("finds a word however its sound was spelled", () => {
    for (const [typed, stored] of [["হাড়ি", "রঙিন হাঁড়ি"], ["পাখী", "পাখির খাবার"], ["ঘূঘূ", "ঘুঘু পাখি"], ["জত্ন", "পাখির যত্ন"], ["পরিস্কার", "পরিষ্কার খাঁচা"], ["ব্যবহার", "ব্যবহারবিধি"], ["৫০০", "500 গ্রাম"]] as const) {
      expect(toSearchText(stored), `${typed} in ${stored}`).toContain(toSearchText(typed));
    }
    expect(toSearchText("যেমন")).toBe("জেমন");
  });
  it("truncates on a word", () => {
    expect(truncate("one two three four", 12)).toBe("one two…");
    expect(truncate("short", 12)).toBe("short");
  });
});

describe("languages", () => {
  it("prefixes only English paths", () => {
    expect(localPath("bn", "/shop")).toBe("/shop");
    expect(localPath("en", "/shop")).toBe("/en/shop");
    expect(localPath("en", "/")).toBe("/en");
    expect(localPath("en", "https://x.com")).toBe("https://x.com");
    expect(stripLang("/en/shop")).toBe("/shop");
    expect(stripLang("/en")).toBe("/");
    expect(stripLang("/english")).toBe("/english");
  });
  it("falls back to Bengali", () => {
    expect(pick("en", "খাবার", "")).toBe("খাবার");
    expect(pick("en", "খাবার", "Food")).toBe("Food");
    expect(pick("bn", "খাবার", "Food")).toBe("খাবার");
  });
});

describe("order workflow", () => {
  it("only allows the documented moves", () => {
    expect(canMove("new", "confirmed")).toBe(true);
    expect(canMove("new", "shipped")).toBe(false);
    expect(canMove("shipped", "cancelled")).toBe(false);
    expect(canMove("shipped", "returned")).toBe(true);
    expect(canMove("cancelled", "new")).toBe(false);
  });
  it("has no move back and no move to itself", () => {
    for (const status of ORDER_STATUSES) expect(TRANSITIONS[status]).not.toContain(status);
    expect(TRANSITIONS.cancelled).toHaveLength(0);
    expect(TRANSITIONS.returned).toHaveLength(0);
  });
  it("suggests a forward step", () => {
    expect(nextStep("new")).toBe("confirmed");
    expect(nextStep("processing")).toBe("shipped");
    expect(nextStep("delivered")).toBeNull();
    expect(nextStep("cancelled")).toBeNull();
  });
});

describe("cart cookie", () => {
  it("round-trips", () => {
    const lines = [{ variantId: 12, qty: 2, seenPrice: 350 }, { variantId: 7, qty: 1, seenPrice: 90 }];
    expect(parseCart(serializeCart(lines))).toEqual(lines);
    expect(cartCount(lines)).toBe(3);
  });
  it("ignores damaged or hostile values", () => {
    expect(parseCart("12.2.350_x.y.z_0.1.1_5.0.10_<script>")).toEqual([{ variantId: 12, qty: 2, seenPrice: 350 }]);
    expect(parseCart("1.999.10")[0]!.qty).toBe(99);
    expect(parseCart(null)).toEqual([]);
    expect(parseCart(Array.from({ length: 200 }, (_, i) => `${i + 1}.1.1`).join("_"))).toHaveLength(30);
  });
  it("replaces and removes lines", () => {
    const one = upsertLine([], { variantId: 1, qty: 1, seenPrice: 5 });
    expect(upsertLine(one, { variantId: 1, qty: 3, seenPrice: 5 })).toEqual([{ variantId: 1, qty: 3, seenPrice: 5 }]);
    expect(upsertLine(one, { variantId: 1, qty: 0, seenPrice: 5 })).toEqual([]);
  });
});

describe("CSV", () => {
  it("reads quotes, line breaks, BOM and semicolons", () => {
    expect(parseCsv('\uFEFFname;price\r\n"ক; খ";"1""2"\r\n')).toEqual([["name", "price"], ["ক; খ", '1"2']]);
    expect(csvRecords("Name, Price \nx,5\n\n").records).toEqual([{ row: 2, values: { name: "x", price: "5" } }]);
  });
  it("reports the row number the owner sees, even after empty rows", () => {
    expect(csvRecords("name,price\n,\nx,5\n\ny,6").records.map((record) => [record.row, record.values.name])).toEqual([[3, "x"], [5, "y"]]);
  });
  it("reads an exported file back unchanged", () => {
    const text = "- প্রথম\n+ দ্বিতীয়, \"উদ্ধৃতি\"";
    expect(csvRecords(toCsv(["a", "b"], [[text, 5]])).records[0]!.values).toEqual({ a: text, b: "5" });
  });
  it("neutralises spreadsheet formulas", () => {
    const csv = toCsv(["a"], [["=HYPERLINK(\"http://bad\")"], [-5], ["+880"]]);
    expect(csv).toContain("\"'=HYPERLINK(");
    expect(csv).toContain("\r\n-5\r\n");
    expect(csv).toContain("'+880");
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });
});

describe("image signatures", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0x90, 0, 0, 0, 0xc8, 8, 6, 0, 0, 0]);
  it("reads PNG size", () => expect(readImageInfo(png)).toEqual({ ext: "png", mime: "image/png", width: 400, height: 200 }));
  it("rejects SVG, HTML and short files", () => {
    const bytes = (text: string) => new TextEncoder().encode(text);
    expect(readImageInfo(bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'))).toBeNull();
    expect(readImageInfo(bytes("<html><script>alert(1)</script></html>".padEnd(80)))).toBeNull();
    expect(readImageInfo(new Uint8Array(3))).toBeNull();
    expect(readImageInfo(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
});

describe("districts", () => {
  it("has all 64, each once", () => {
    expect(DISTRICT_CODES).toHaveLength(64);
    expect(new Set(DISTRICT_CODES).size).toBe(64);
    expect(isDistrict("dhaka")).toBe(true);
    expect(isDistrict("kolkata")).toBe(false);
    expect(districtName("bogura", "bn")).toBe("বগুড়া");
  });
});

describe("roles", () => {
  it("keeps sensitive areas with the owner", () => {
    expect(ROLE_AREAS.owner).toEqual(AREAS);
    for (const area of ["team", "audit", "backup"] as const) {
      expect(can("manager", area)).toBe(false);
      expect(can("staff", area)).toBe(false);
    }
    expect(can("staff", "settings")).toBe(false);
    expect(can("staff", "payments")).toBe(false);
    expect(can("staff", "orders")).toBe(true);
  });
});

describe("message templates", () => {
  it("fills fields and drops lines with nothing to say", () => {
    const text = fillTemplate("প্রিয় {নাম},\nকুরিয়ার: {কুরিয়ার}\nমোট {মোট}", { নাম: "রহিম", মোট: "৳৫০০" });
    expect(text).toBe("প্রিয় রহিম,\nমোট ৳৫০০");
  });
});

describe("YouTube links", () => {
  it.each(["hpq7mheBdqk", "https://www.youtube.com/watch?v=hpq7mheBdqk&t=5", "https://youtu.be/hpq7mheBdqk?si=abc", "https://youtube.com/shorts/hpq7mheBdqk", "m.youtube.com/watch?v=hpq7mheBdqk", "https://www.youtube.com/embed/hpq7mheBdqk"])("reads %s", (input) => expect(parseYouTubeId(input)).toBe("hpq7mheBdqk"));
  it.each(["", "https://vimeo.com/123", "https://evil.com/watch?v=hpq7mheBdqk", "https://youtube.com/@birdsofvillage", "javascript:alert(1)"])("rejects %s", (input) => expect(parseYouTubeId(input)).toBeNull());
});

describe("settings", () => {
  it("uses defaults for missing or damaged values without losing good ones", () => {
    const settings = parseSettings([
      { key: "checkout", value: '{"isOpen":"yes","minOrder":200,"maxQtyPerItem":5000}' },
      { key: "contact", value: "not json" },
    ]);
    expect(settings.checkout).toMatchObject({ isOpen: true, minOrder: 200, maxQtyPerItem: 20 });
    expect(settings.contact.phone).toBe("");
    expect(settings.store.name).toBe("Birds of Village");
  });
});

describe("form validation", () => {
  const form = (entries: Array<[string, string]>) => {
    const data = new FormData();
    for (const [key, value] of entries) data.append(key, value);
    return data;
  };
  it("collects arrays and keeps the last plain value", () => {
    expect(formToObject(form([["a", "1"], ["a", "2"], ["b[]", "x"], ["b[]", "y"]]))).toEqual({ a: "2", b: ["x", "y"] });
  });
  it("understands Bengali digits, commas and the Taka sign", () => {
    const schema = z.object({ price: wholeNumber("দাম"), sale: optionalNumber("ছাড়"), on: checkbox, ids: idList });
    const result = parseForm(schema, form([["price", "৳১,২৫০"], ["sale", ""], ["on", "on"], ["ids[]", "3"], ["ids[]", "9"]]));
    expect(result).toEqual({ ok: true, data: { price: 1250, sale: null, on: true, ids: [3, 9] } });
  });
  it("reports one clear message per field", () => {
    const schema = z.object({ name: line("নাম"), price: wholeNumber("দাম"), slug: slugField, url: optionalUrl("লিংক"), href: linkField("লিংক"), date: optionalDate });
    const result = parseForm(schema, form([["name", "   "], ["price", "১২.৫"], ["slug", "Bad Slug!"], ["url", "javascript:alert(1)"], ["href", "//evil.com"], ["date", "2027-13-01"]]));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.name).toBe("নাম লিখুন");
      expect(Object.keys(result.errors).sort()).toEqual(["date", "href", "name", "price", "slug", "url"]);
    }
  });
});
