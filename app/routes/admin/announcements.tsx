import { z } from "zod";
import { ActionForm, ConfirmButton, EditRow, Empty, PageHead, Panel, Tag } from "~/components/admin/parts";
import { HomeTabs } from "~/components/admin/tabs";
import { Button, Check, TextField } from "~/components/ui";
import { DAY_MS, toDateInput } from "~/core/dates";
import { checkbox, line, linkField, optionalDate, optionalId, optionalLine, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { type AnnouncementRow, deleteSimple, listAnnouncements, saveSimple } from "~/server/services/content.server";
import type { Route } from "./+types/announcements";

export const middleware = [requireArea("content")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ rows: await listAnnouncements(getApp(context).db) });

const schema = z.object({ id: optionalId, message_bn: line("ঘোষণা", { min: 2, max: 160 }), message_en: optionalLine("ঘোষণা", 160), href: linkField("লিংক"), starts_at: optionalDate, ends_at: optionalDate, is_active: checkbox });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  if (form.get("intent") === "delete") {
    await deleteSimple(app, actor, "announcements", Number(form.get("id")) || 0);
    return done("ঘোষণা মুছে ফেলা হয়েছে।");
  }
  if (form.get("intent") !== "save") return unknownAction();
  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  const { id, ends_at, ...values } = parsed.data;
  await saveSimple(app, actor, "announcements", id, { ...values, ends_at: ends_at === null ? null : ends_at + DAY_MS });
  return done("ঘোষণা সেভ হয়েছে।");
}

const AnnouncementForm = ({ row }: { row?: AnnouncementRow }) => {
  const id = row?.id ?? "new";
  return (
    <ActionForm intent="save" fields={{ id: row?.id }} clears={!row}>
      {({ errors, busy }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="ঘোষণা" name="message_bn" id={`a-text-${id}`} defaultValue={row?.message_bn} error={errors.message_bn} placeholder="যেমন: ঈদের ছুটিতে ডেলিভারি বন্ধ থাকবে" />
          <TextField label="ঘোষণা, ইংরেজিতে" name="message_en" id={`a-text-en-${id}`} defaultValue={row?.message_en} error={errors.message_en} />
          <TextField label="লিংক" name="href" id={`a-href-${id}`} note="ঐচ্ছিক" defaultValue={row?.href} error={errors.href} placeholder="/shop" className="md:col-span-2" />
          <TextField label="শুরু" name="starts_at" id={`a-start-${id}`} type="date" note="ঐচ্ছিক" defaultValue={toDateInput(row?.starts_at)} error={errors.starts_at} />
          <TextField label="শেষ" name="ends_at" id={`a-end-${id}`} type="date" note="ঐচ্ছিক" defaultValue={toDateInput(row?.ends_at ? row.ends_at - DAY_MS : null)} error={errors.ends_at} />
          <Check name="is_active" label="চালু" defaultChecked={row ? row.is_active === 1 : true} />
          <Button className="justify-self-start md:col-span-2" disabled={busy}>সেভ করুন</Button>
        </div>
      )}
    </ActionForm>
  );
};

export default function Announcements({ loaderData: { rows } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="হোমপেজ ও ব্যানার" />
      <HomeTabs />
      <Panel title="নতুন ঘোষণা" text="সব পাতার একেবারে উপরে হলুদ দাগে দেখায়। একসঙ্গে একটিই দেখানো হয়।" className="mb-5"><AnnouncementForm /></Panel>
      <Panel className="py-1 sm:py-1">
        {rows.length ? rows.map((row) => (
          <EditRow key={row.id} title={row.message_bn} meta={row.message_en} tags={row.is_active ? <Tag tone="good">চালু</Tag> : <Tag>বন্ধ</Tag>}>
            <AnnouncementForm row={row} />
            <ActionForm intent="delete" fields={{ id: row.id }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask="ঘোষণাটি মুছে ফেলবেন?">মুছে ফেলুন</ConfirmButton>}</ActionForm>
          </EditRow>
        )) : <Empty title="কোনো ঘোষণা নেই" />}
      </Panel>
    </>
  );
}
