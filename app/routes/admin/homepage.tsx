import { ExternalLink } from "lucide-react";
import { z } from "zod";
import { HomeTabs } from "~/components/admin/tabs";
import { ActionForm, EditRow, MoveButtons, PageHead, Panel, Tag } from "~/components/admin/parts";
import { Button, buttonClass, Check, TextArea, TextField } from "~/components/ui";
import { checkbox, optionalLine, optionalText, parseForm, wholeNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { HOME_SECTIONS, type HomeSectionRow, type HomeSectionType, listHomeSections, saveSimple } from "~/server/services/content.server";
import { moveRow } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/homepage";

export const middleware = [requireArea("content")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ sections: await listHomeSections(getApp(context).db, { all: true }) });

const schema = z.object({ type: z.enum(HOME_SECTIONS), title_bn: optionalLine("শিরোনাম", 120), title_en: optionalLine("শিরোনাম", 120), text_bn: optionalText("লেখা", 2000), text_en: optionalText("লেখা", 2000), item_limit: wholeNumber("সংখ্যা", { min: 1, max: 24 }).optional(), is_visible: checkbox });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const form = await request.formData();
  if (form.get("intent") === "move") {
    await moveRow(app, "home_sections", String(form.get("id")), form.get("direction") === "up" ? "up" : "down");
    return done("ক্রম বদলেছে।");
  }
  if (form.get("intent") !== "save") return unknownAction();
  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  const { type, item_limit, ...values } = parsed.data;
  await saveSimple(app, getAdmin(context), "home_sections", type, { ...values, ...(item_limit === undefined ? {} : { item_limit }) });
  return done("হোমপেজ বদলেছে।");
}

/** What each part is, and how it fills itself. */
const ABOUT: Record<HomeSectionType, { name: string; help: string; items?: boolean }> = {
  hero: { name: "প্রথম দৃশ্য", help: "বড় লেখা আর হাঁড়িতে বসা পাখির তাক। পাখিগুলো আসে \"পাখির তালিকা\" থেকে।" },
  banners: { name: "ব্যানার", help: "\"ব্যানার\" ট্যাবে যেগুলো চালু আছে।" },
  featured: { name: "বাছাই করা পণ্য", help: "যেসব পণ্যে \"বাছাই করা\" টিক আছে।", items: true },
  best_sellers: { name: "বেশি বিক্রি", help: "গত ৯০ দিনে ডেলিভারি হওয়া অর্ডার থেকে নিজে হিসাব হয়। বিক্রি না থাকলে দেখায় না।", items: true },
  new_arrivals: { name: "নতুন পণ্য", help: "সবশেষে প্রকাশ করা পণ্য।", items: true },
  offers: { name: "ছাড়", help: "যেসব পণ্যে ছাড়ের দাম দেওয়া আছে।", items: true },
  categories: { name: "ক্যাটাগরি", help: "ক্যাটাগরির তালিকা থেকে আসে।" },
  videos: { name: "ভিডিও", help: "আগে বাছাই করা ভিডিও, তারপর নতুনগুলো।", items: true },
  guides: { name: "গাইড", help: "সবশেষে প্রকাশ করা গাইড।", items: true },
  why_us: { name: "কেন আমরা", help: "নিজেদের কথা। প্রতি লাইনে একটি করে।" },
  reviews: { name: "ক্রেতার মতামত", help: "আপনার অনুমোদন করা মতামত। না থাকলে দেখায় না।", items: true },
  faq: { name: "সাধারণ প্রশ্ন", help: "যেসব প্রশ্নে \"হোমপেজে দেখান\" টিক আছে।" },
};

const SectionForm = ({ row }: { row: HomeSectionRow }) => (
  <ActionForm intent="save" fields={{ type: row.type }}>
    {({ errors, busy }) => (
      <div className="grid gap-4 md:grid-cols-2">
        {row.type !== "banners" && (
          <>
            <TextField label="শিরোনাম" name="title_bn" id={`${row.type}-title`} defaultValue={row.title_bn} error={errors.title_bn} />
            <TextField label="শিরোনাম, ইংরেজিতে" name="title_en" id={`${row.type}-title-en`} defaultValue={row.title_en} error={errors.title_en} />
            <TextArea label="ছোট লেখা" name="text_bn" id={`${row.type}-text`} rows={row.type === "why_us" ? 7 : 2} defaultValue={row.text_bn} error={errors.text_bn} hint={row.type === "why_us" ? "প্রতিটি লাইন - দিয়ে শুরু করুন। দুই তারার মাঝের কথা **এভাবে** শিরোনাম হয়।" : undefined} />
            <TextArea label="ছোট লেখা, ইংরেজিতে" name="text_en" id={`${row.type}-text-en`} rows={row.type === "why_us" ? 7 : 2} defaultValue={row.text_en} error={errors.text_en} />
          </>
        )}
        {ABOUT[row.type].items && <TextField label="কয়টি দেখাবে" name="item_limit" id={`${row.type}-limit`} inputMode="numeric" defaultValue={row.item_limit} error={errors.item_limit} />}
        <Check name="is_visible" label="হোমপেজে দেখান" defaultChecked={row.is_visible === 1} className="self-end" />
        <Button disabled={busy} className="justify-self-start md:col-span-2">সেভ করুন</Button>
      </div>
    )}
  </ActionForm>
);

export default function Homepage({ loaderData: { sections } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="হোমপেজ ও ব্যানার" actions={<a href="/" target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}>হোমপেজ দেখুন<ExternalLink size={15} aria-hidden /></a>} />
      <HomeTabs />
      <Panel text="তীর চেপে অংশগুলো উপরে-নিচে সরান। যেটি দেখাতে চান না, সেটির টিক তুলে দিন।">
        <div className="border-t border-line">
          {sections.map((row, index) => (
            <div key={row.type} className="flex items-start gap-1 border-b border-line last:border-0">
              <div className="pt-3"><MoveButtons id={row.type} name={ABOUT[row.type].name} first={index === 0} last={index === sections.length - 1} /></div>
              <div className="min-w-0 flex-1"><EditRow title={ABOUT[row.type].name} meta={ABOUT[row.type].help} tags={row.is_visible ? null : <Tag>লুকানো</Tag>}><SectionForm row={row} /></EditRow></div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
