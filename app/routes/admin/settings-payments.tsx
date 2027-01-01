import { z } from "zod";
import { ActionForm, PageHead, Panel, Tag } from "~/components/admin/parts";
import { SettingsTabs } from "~/components/admin/tabs";
import { Button, Check, Notice, SelectField, TextArea, TextField } from "~/components/ui";
import { checkbox, line, optionalLine, optionalPhone, optionalText, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { listPaymentMethods, type PaymentMethod, savePaymentMethod } from "~/server/services/settings.server";
import type { Route } from "./+types/settings-payments";

export const middleware = [requireArea("settings")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ methods: await listPaymentMethods(getApp(context).db, { includeDisabled: true }) });

const schema = z.object({
  code: z.string().min(1).max(30), name_bn: line("নাম", { min: 2, max: 60 }), name_en: optionalLine("ইংরেজি নাম", 60), account_number: optionalPhone, account_type: z.enum(["personal", "merchant", "agent", ""]).catch(""),
  instructions_bn: optionalText("নির্দেশনা", 500), instructions_en: optionalText("নির্দেশনা", 500), requires_reference: checkbox, is_enabled: checkbox,
});

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  const method = (await listPaymentMethods(app.db, { includeDisabled: true })).find((item) => item.code === parsed.data.code);
  if (!method || method.kind === "gateway") return unknownAction();
  if (parsed.data.is_enabled && method.kind === "manual" && !parsed.data.account_number) return checkFields({ account_number: "চালু করতে নিজের নম্বর দিন" });
  await savePaymentMethod(app, getAdmin(context), parsed.data);
  return done(`${parsed.data.name_bn} ${parsed.data.is_enabled ? "চালু আছে" : "বন্ধ আছে"}।`);
}

const MethodForm = ({ method }: { method: PaymentMethod }) => {
  const manual = method.kind === "manual";
  return (
    <ActionForm intent="save" fields={{ code: method.code }}>
      {({ errors, busy }) => (
        <div className="grid gap-4 md:grid-cols-2">
          {manual && (
            <>
              <TextField label="আপনার নম্বর" name="account_number" id={`${method.code}-number`} inputMode="tel" defaultValue={method.account_number} error={errors.account_number} hint="ভালো করে মিলিয়ে নিন। কাস্টমার এই নম্বরেই টাকা পাঠাবেন।" />
              <SelectField label="অ্যাকাউন্টের ধরন" name="account_type" id={`${method.code}-type`} defaultValue={method.account_type}><option value="personal">Personal (Send Money)</option><option value="merchant">Merchant (Payment)</option><option value="agent">Agent (Cash Out)</option></SelectField>
            </>
          )}
          <TextField label="কাস্টমার যে নাম দেখবেন" name="name_bn" id={`${method.code}-name`} defaultValue={method.name_bn} error={errors.name_bn} />
          <TextField label="ইংরেজি নাম" name="name_en" id={`${method.code}-name-en`} defaultValue={method.name_en} error={errors.name_en} />
          <TextArea label="বাড়তি নির্দেশনা" name="instructions_bn" id={`${method.code}-text`} note="ঐচ্ছিক" rows={2} defaultValue={method.instructions_bn} error={errors.instructions_bn} />
          <TextArea label="নির্দেশনা, ইংরেজিতে" name="instructions_en" id={`${method.code}-text-en`} note="ঐচ্ছিক" rows={2} defaultValue={method.instructions_en} error={errors.instructions_en} />
          <div className="md:col-span-2">
            {manual && <Check name="requires_reference" label="অর্ডারের সময়ই Transaction ID লাগবে" hint="টিক না দিলে কাস্টমার অর্ডারের পরেও দিতে পারবেন" defaultChecked={method.requires_reference === 1} />}
            <Check name="is_enabled" label="চালু" defaultChecked={method.is_enabled === 1} />
            <Button className="mt-3" disabled={busy}>সেভ করুন</Button>
          </div>
        </div>
      )}
    </ActionForm>
  );
};

export default function PaymentSettings({ loaderData: { methods } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="সেটিংস" />
      <SettingsTabs />
      <Notice tone="info" className="mb-5" title="টাকা এসেছে কি না, আপনিই মিলিয়ে দেখবেন">bKash ও Nagad-এর টাকা সরাসরি আপনার নিজের অ্যাকাউন্টে আসে। ওয়েবসাইট শুধু Transaction ID জমা রাখে, নিজে থেকে কিছু যাচাই করে না।</Notice>
      <div className="space-y-5">
        {methods.filter((method) => method.kind !== "gateway").map((method) => <Panel key={method.code} title={method.name_bn} actions={method.is_enabled ? <Tag tone="good">চালু</Tag> : <Tag>বন্ধ</Tag>}><MethodForm method={method} /></Panel>)}
      </div>
    </>
  );
}
