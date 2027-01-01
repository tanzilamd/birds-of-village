import { Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { ImageField } from "~/components/admin/image-field";
import { ActionForm, ConfirmButton, EditRow, Empty, MoveButtons, PageHead, Panel, Tag } from "~/components/admin/parts";
import { Thumb } from "~/components/admin/thumb";
import { BIRD_KINDS } from "~/components/art/birds";
import { THING_KINDS, THING_LABEL } from "~/components/art/things";
import { Button, Check, SelectField, TextArea, TextField } from "~/components/ui";
import { formatNumber } from "~/core/digits";
import { checkbox, line, mediaId, optionalId, optionalLine, optionalText, parseForm, slugField } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { deleteTaxonomy, listAllTaxonomy, moveRow, saveTaxonomy, type TaxonomyRow, type TaxonomyTable } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/taxonomy";

/** Product categories, birds and guide topics work the same way, so one page serves all three. */
const KINDS: Record<TaxonomyTable, { title: string; one: string; text: string; used: string; publicPath: string }> = {
  categories: { title: "ক্যাটাগরি", one: "ক্যাটাগরি", text: "দোকানে পণ্য যেভাবে ভাগ করা থাকবে। এই ক্রমেই মেনু ও হোমপেজে দেখাবে।", used: "টি পণ্য", publicPath: "/shop/" },
  species: { title: "পাখির তালিকা", one: "পাখি", text: "হোমপেজের হাঁড়িতে আর দোকানের বাছাইয়ে এই পাখিগুলো দেখাবে।", used: "টি পণ্য", publicPath: "/shop?bird=" },
  topics: { title: "গাইডের বিষয়", one: "বিষয়", text: "গাইড, ব্লগ ও ভিডিও এই বিষয়গুলোতে ভাগ করা থাকে।", used: "টি গাইড ও ভিডিও", publicPath: "/guides?topic=" },
};
const tableOf = (url: URL): TaxonomyTable => (["categories", "species", "topics"] as const).find((table) => url.pathname.startsWith(`/admin/${table}`)) ?? "categories";

/** Topics belong to the content team, the other two to the catalogue. Both areas go to the same roles today. */
export const middleware = [requireArea("catalog")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const table = tableOf(url);
  return { table, rows: await listAllTaxonomy(getApp(context), table) };
}

const ART = [...THING_KINDS, ...BIRD_KINDS, ""] as const;
const schema = z.object({
  id: optionalId, slug: slugField, nameBn: line("নাম", { min: 2, max: 60 }), nameEn: optionalLine("ইংরেজি নাম", 60), descriptionBn: optionalText("পরিচয়", 400), descriptionEn: optionalText("পরিচয়", 400),
  art: z.enum(ART).catch(""), mediaId, isVisible: checkbox,
});

export async function action({ context, request, url }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const table = tableOf(url);
  const form = await request.formData();
  const id = Number(form.get("id")) || 0;
  switch (form.get("intent")) {
    case "save": {
      const parsed = parseForm(schema, form);
      if (!parsed.ok) return checkFields(parsed.errors);
      await saveTaxonomy(app, actor, table, parsed.data);
      return done(`${parsed.data.nameBn} সেভ হয়েছে।`);
    }
    case "move":
      await moveRow(app, table, id, form.get("direction") === "up" ? "up" : "down");
      return done("ক্রম বদলেছে।");
    case "delete":
      await deleteTaxonomy(app, actor, table, id);
      return done("মুছে ফেলা হয়েছে।");
    default:
      return unknownAction();
  }
}

const BIRD_LABEL: Record<string, string> = { budgie: "বাজরিগার", cockatiel: "ককাটেল", lovebird: "লাভবার্ড", finch: "ফিঞ্চ", dove: "ঘুঘু", parakeet: "টিয়া" };

function Fields({ table, row }: { table: TaxonomyTable; row?: TaxonomyRow }) {
  const id = row?.id ?? "new";
  const arts = table === "categories" ? THING_KINDS.map((kind) => [kind, THING_LABEL[kind]] as const) : BIRD_KINDS.map((kind) => [kind, BIRD_LABEL[kind]!] as const);
  return (
    <ActionForm intent="save" fields={{ id: row?.id }} clears={!row}>
      {({ errors, busy }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="নাম" name="nameBn" id={`name-${id}`} defaultValue={row?.name_bn} error={errors.nameBn} required />
          <TextField label="ইংরেজি নাম" name="nameEn" id={`name-en-${id}`} defaultValue={row?.name_en} error={errors.nameEn} />
          <SelectField label="আঁকা ছবি" name="art" id={`art-${id}`} defaultValue={row?.art ?? arts[0]![0]} hint="পণ্যের নিজের ছবি না থাকলে এটি দেখায়">{table === "topics" && <option value="">নেই</option>}{arts.map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</SelectField>
          <TextField label="ওয়েব ঠিকানা" name="slug" id={`slug-${id}`} defaultValue={row?.slug} error={errors.slug} hint="ফাঁকা রাখলে নিজে তৈরি হবে" />
          <TextArea label="ছোট পরিচয়" name="descriptionBn" id={`text-${id}`} rows={2} defaultValue={row?.description_bn} error={errors.descriptionBn} />
          <TextArea label="পরিচয়, ইংরেজিতে" name="descriptionEn" id={`text-en-${id}`} rows={2} defaultValue={row?.description_en} error={errors.descriptionEn} />
          <ImageField label="নিজের ছবি (ঐচ্ছিক)" name="mediaId" initial={row?.image ? [row.image] : []} alt={row?.name_bn} />
          <div className="flex flex-col justify-end gap-4"><Check name="isVisible" label="ওয়েবসাইটে দেখান" defaultChecked={row ? row.is_visible === 1 : true} /><Button className="self-start" disabled={busy}>সেভ করুন</Button></div>
        </div>
      )}
    </ActionForm>
  );
}

export default function Taxonomy({ loaderData: { table, rows } }: Route.ComponentProps) {
  const kind = KINDS[table];
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead title={kind.title} back={table === "topics" ? { to: "/admin/articles", label: "গাইড ও ব্লগ" } : undefined} actions={<Button type="button" size="sm" onClick={() => setAdding(!adding)}><Plus size={18} aria-hidden />{adding ? "বন্ধ করুন" : `নতুন ${kind.one}`}</Button>}>{kind.text}</PageHead>
      {adding && <Panel title={`নতুন ${kind.one}`} className="mb-5"><Fields table={table} /></Panel>}
      <Panel className="py-1 sm:py-1">
        {rows.length ? rows.map((row, index) => (
          <div key={row.id} className="flex items-start gap-1 border-b border-line last:border-0">
            <div className="pt-3"><MoveButtons id={row.id} name={row.name_bn} first={index === 0} last={index === rows.length - 1} /></div>
            <div className="min-w-0 flex-1">
              <EditRow title={row.name_bn} meta={`${formatNumber(row.used)}${kind.used}`} lead={<Thumb image={row.image} art={row.art} className="size-11" />} tags={row.is_visible ? null : <Tag>লুকানো</Tag>}>
                <Fields table={table} row={row} />
                <ActionForm intent="delete" fields={{ id: row.id }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask={`"${row.name_bn}" মুছে ফেলবেন?${row.used ? ` এর ${formatNumber(row.used)}${kind.used} মুছবে না, শুধু এই ভাগ থেকে বেরিয়ে যাবে।` : ""}`}>মুছে ফেলুন</ConfirmButton>}</ActionForm>
              </EditRow>
            </div>
          </div>
        )) : <Empty title="তালিকা ফাঁকা" />}
      </Panel>
    </>
  );
}
