export const TEMPLATE_FIELDS = {
  নাম: "কাস্টমারের নাম",
  অর্ডার: "অর্ডার নম্বর",
  মোট: "মোট টাকা",
  বাকি: "বাকি টাকা",
  পণ্য: "পণ্যের তালিকা",
  কুরিয়ার: "কুরিয়ারের নাম",
  ট্র্যাকিং: "ট্র্যাকিং নম্বর",
  লিংক: "অর্ডার দেখার লিংক",
  দোকান: "দোকানের নাম",
} as const;

export type TemplateField = keyof typeof TEMPLATE_FIELDS;

/** Replaces {নাম}-style placeholders. Lines whose only placeholder is empty are dropped. */
export function fillTemplate(template: string, values: Partial<Record<TemplateField, string>>): string {
  const names = Object.keys(TEMPLATE_FIELDS).join("|");
  return template
    .normalize("NFC")
    .split("\n")
    .filter((line) => {
      const used = [...line.matchAll(new RegExp(`\\{(${names.normalize("NFC")})\\}`, "g"))].map((match) => match[1] as TemplateField);
      return used.length === 0 || used.some((name) => lookup(values, name));
    })
    .map((line) => line.replace(new RegExp(`\\{(${names.normalize("NFC")})\\}`, "g"), (_, name: string) => lookup(values, name)))
    .join("\n")
    .trim();
}

function lookup(values: Partial<Record<TemplateField, string>>, name: string): string {
  const key = Object.keys(values).find((candidate) => candidate.normalize("NFC") === name.normalize("NFC"));
  return key ? (values[key as TemplateField] ?? "") : "";
}
