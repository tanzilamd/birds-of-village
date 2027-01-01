import { Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { ImageField } from "~/components/admin/image-field";
import { ActionForm, ConfirmButton, EditRow, Empty, MoveButtons, PageHead, Panel, Tag } from "~/components/admin/parts";
import { HomeTabs } from "~/components/admin/tabs";
import { Button, Check, SelectField, TextField } from "~/components/ui";
import { DAY_MS, formatDate, toDateInput } from "~/core/dates";
import { checkbox, line, linkField, mediaId, optionalDate, optionalId, optionalLine, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { type BannerRow, deleteSimple, listBanners, saveSimple } from "~/server/services/content.server";
import { moveRow } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/banners";

export const middleware = [requireArea("content")];

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  return { rows: await listBanners(app, { all: true }), now: app.now };
}

const TONES = ["millet", "leaf", "coral", "sky"] as const;
const TONE_LABEL: Record<(typeof TONES)[number], string> = { millet: "হলুদ", leaf: "সবুজ", coral: "হালকা কমলা", sky: "হালকা নীল" };

/** The end date is included: a banner that ends on the 5th is still shown that whole day. */
const schema = z
  .object({
    id: optionalId, title_bn: line("শিরোনাম", { min: 2, max: 100 }), title_en: optionalLine("শিরোনাম", 100), text_bn: optionalLine("লেখা", 200), text_en: optionalLine("লেখা", 200), button_bn: optionalLine("বোতামের লেখা", 40), button_en: optionalLine("বোতামের লেখা", 40),
    href: linkField("লিংক"), media_id: mediaId, tone: z.enum(TONES), starts_at: optionalDate, ends_at: optionalDate, is_active: checkbox,
  })
  .refine((value) => value.starts_at === null || value.ends_at === null || value.ends_at >= value.starts_at, { path: ["ends_at"], message: "শেষের তারিখ শুরুর পরে হতে হবে" })
  .refine((value) => !value.button_bn || value.href, { path: ["href"], message: "বোতাম চাপলে কোথায় যাবে, সেই লিংক দিন" });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  const id = Number(form.get("id")) || 0;
  if (form.get("intent") === "move") {
    await moveRow(app, "banners", id, form.get("direction") === "up" ? "up" : "down");
    return done("ক্রম বদলেছে।");
  }
  if (form.get("intent") === "delete") {
    await deleteSimple(app, actor, "banners", id);
    return done("ব্যানার মুছে ফেলা হয়েছে।");
  }
  if (form.get("intent") !== "save") return unknownAction();
  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  const { id: rowId, ends_at, ...values } = parsed.data;
  await saveSimple(app, actor, "banners", rowId, { ...values, ends_at: ends_at === null ? null : ends_at + DAY_MS });
  return done("ব্যানার সেভ হয়েছে।");
}

function BannerForm({ row, onDone }: { row?: BannerRow; onDone?: () => void }) {
  const id = row?.id ?? "new";
  return (
    <ActionForm intent="save" fields={{ id: row?.id }} clears={!row} onDone={onDone}>
      {({ errors, busy }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="শিরোনাম" name="title_bn" id={`b-title-${id}`} defaultValue={row?.title_bn} error={errors.title_bn} required />
          <TextField label="শিরোনাম, ইংরেজিতে" name="title_en" id={`b-title-en-${id}`} defaultValue={row?.title_en} error={errors.title_en} />
          <TextField label="ছোট লেখা" name="text_bn" id={`b-text-${id}`} defaultValue={row?.text_bn} error={errors.text_bn} />
          <TextField label="ছোট লেখা, ইংরেজিতে" name="text_en" id={`b-text-en-${id}`} defaultValue={row?.text_en} error={errors.text_en} />
          <TextField label="বোতামের লেখা" name="button_bn" id={`b-button-${id}`} defaultValue={row?.button_bn} error={errors.button_bn} placeholder="যেমন: দেখুন" />
          <TextField label="বোতামের লেখা, ইংরেজিতে" name="button_en" id={`b-button-en-${id}`} defaultValue={row?.button_en} error={errors.button_en} />
          <TextField label="কোথায় যাবে" name="href" id={`b-href-${id}`} defaultValue={row?.href} error={errors.href} placeholder="/shop" hint="নিজের পাতা হলে / দিয়ে শুরু, যেমন /product/…" />
          <SelectField label="রং" name="tone" id={`b-tone-${id}`} defaultValue={row?.tone ?? "millet"}>{TONES.map((tone) => <option key={tone} value={tone}>{TONE_LABEL[tone]}</option>)}</SelectField>
          <TextField label="শুরু" name="starts_at" id={`b-start-${id}`} type="date" defaultValue={toDateInput(row?.starts_at)} error={errors.starts_at} hint="ফাঁকা রাখলে এখনই" />
          <TextField label="শেষ" name="ends_at" id={`b-end-${id}`} type="date" defaultValue={toDateInput(row?.ends_at ? row.ends_at - DAY_MS : null)} error={errors.ends_at} hint="ফাঁকা রাখলে বন্ধ না করা পর্যন্ত" />
          <ImageField label="ছবি (ঐচ্ছিক)" name="media_id" initial={row?.image ? [row.image] : []} />
          <div className="flex flex-col justify-end gap-4"><Check name="is_active" label="চালু" defaultChecked={row ? row.is_active === 1 : true} /><Button className="self-start" disabled={busy}>সেভ করুন</Button></div>
        </div>
      )}
    </ActionForm>
  );
}

const state = (row: BannerRow, now: number) =>
  !row.is_active ? <Tag>বন্ধ</Tag> : row.starts_at && row.starts_at > now ? <Tag tone="warn">{formatDate(row.starts_at)} থেকে</Tag> : row.ends_at && row.ends_at <= now ? <Tag>শেষ হয়েছে</Tag> : <Tag tone="good">চলছে</Tag>;

export default function Banners({ loaderData: { rows, now } }: Route.ComponentProps) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead title="হোমপেজ ও ব্যানার" actions={<Button type="button" size="sm" onClick={() => setAdding(!adding)}><Plus size={18} aria-hidden />{adding ? "বন্ধ করুন" : "নতুন ব্যানার"}</Button>} />
      <HomeTabs />
      {adding && <Panel title="নতুন ব্যানার" className="mb-5"><BannerForm onDone={() => setAdding(false)} /></Panel>}
      <Panel className="py-1 sm:py-1">
        {rows.length ? rows.map((row, index) => (
          <div key={row.id} className="flex items-start gap-1 border-b border-line last:border-0">
            <div className="pt-3"><MoveButtons id={row.id} name={row.title_bn} first={index === 0} last={index === rows.length - 1} /></div>
            <div className="min-w-0 flex-1">
              <EditRow title={row.title_bn} meta={row.text_bn} tags={state(row, now)}>
                <BannerForm row={row} />
                <ActionForm intent="delete" fields={{ id: row.id }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask={`"${row.title_bn}" ব্যানারটি মুছে ফেলবেন?`}>মুছে ফেলুন</ConfirmButton>}</ActionForm>
              </EditRow>
            </div>
          </div>
        )) : <Empty title="কোনো ব্যানার নেই" text="নতুন অফার বা জরুরি গাইড সবার আগে দেখাতে ব্যানার দিন।" />}
      </Panel>
    </>
  );
}
