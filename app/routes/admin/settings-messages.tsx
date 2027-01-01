import { z } from "zod";
import { ActionForm, ConfirmButton, EditRow, PageHead, Panel } from "~/components/admin/parts";
import { SettingsTabs } from "~/components/admin/tabs";
import { Button, TextArea, TextField } from "~/components/ui";
import { TEMPLATE_FIELDS } from "~/core/message-templates";
import { line, optionalText, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { randomString } from "~/server/crypto.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { deleteSimple, listTemplates, type MessageTemplate, saveSimple } from "~/server/services/content.server";
import type { Route } from "./+types/settings-messages";

export const middleware = [requireArea("settings")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ rows: await listTemplates(getApp(context).db) });

const schema = z.object({ code: z.string().regex(/^[a-z0-9_]{0,30}$/), name: line("নাম", { min: 2, max: 60 }), body: optionalText("মেসেজ", 1000).refine((value) => value.length > 4, "মেসেজ লিখুন") });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  if (form.get("intent") === "delete") {
    await deleteSimple(app, actor, "message_templates", String(form.get("code") ?? ""));
    return done("মেসেজটি মুছে ফেলা হয়েছে।");
  }
  if (form.get("intent") !== "save") return unknownAction();
  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  const { code, ...values } = parsed.data;
  await saveSimple(app, actor, "message_templates", code || null, code ? values : { ...values, code: `m_${randomString(8, "abcdefghijklmnopqrstuvwxyz")}` });
  return done("মেসেজ সেভ হয়েছে।");
}

const MessageForm = ({ row }: { row?: MessageTemplate }) => {
  const id = row?.code ?? "new";
  return (
    <ActionForm intent="save" fields={{ code: row?.code ?? "" }} clears={!row}>
      {({ errors, busy }) => (
        <div className="space-y-4">
          <TextField label="মেসেজের নাম" name="name" id={`m-name-${id}`} defaultValue={row?.name} error={errors.name} hint="শুধু আপনার চেনার জন্য" />
          <TextArea label="লেখা" name="body" id={`m-body-${id}`} rows={8} defaultValue={row?.body} error={errors.body} />
          <Button disabled={busy}>সেভ করুন</Button>
        </div>
      )}
    </ActionForm>
  );
};

export default function MessageSettings({ loaderData: { rows } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="সেটিংস" />
      <SettingsTabs />
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <Panel title="কাস্টমারকে পাঠানোর তৈরি মেসেজ" text="অর্ডারের পাতা থেকে এক চাপে WhatsApp বা SMS-এ খুলবে। ওয়েবসাইট নিজে থেকে কিছু পাঠায় না।">
            <div className="border-t border-line">
              {rows.map((row) => (
                <EditRow key={row.code} title={row.name} meta={row.body.split("\n")[1] ?? row.body.split("\n")[0]}>
                  <MessageForm row={row} />
                  <ActionForm intent="delete" fields={{ code: row.code }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask={`"${row.name}" মেসেজটি মুছে ফেলবেন?`}>মুছে ফেলুন</ConfirmButton>}</ActionForm>
                </EditRow>
              ))}
            </div>
          </Panel>
          <Panel title="নতুন মেসেজ"><MessageForm /></Panel>
        </div>
        <Panel title="যা নিজে থেকে বসবে" text="লেখার ভেতরে এভাবে লিখলে অর্ডারের তথ্য বসে যাবে। তথ্য না থাকলে পুরো লাইনটি বাদ যাবে।">
          <dl className="space-y-1.5">{Object.entries(TEMPLATE_FIELDS).map(([field, text]) => <div key={field} className="flex gap-3"><dt className="w-28 shrink-0 font-semibold">{`{${field}}`}</dt><dd className="text-ink-soft">{text}</dd></div>)}</dl>
        </Panel>
      </div>
    </>
  );
}
