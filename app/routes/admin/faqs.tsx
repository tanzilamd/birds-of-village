import { z } from "zod";
import { ActionForm, ConfirmButton, EditRow, Empty, MoveButtons, PageHead, Panel, Tag } from "~/components/admin/parts";
import { Button, Check, TextArea, TextField } from "~/components/ui";
import { checkbox, line, optionalId, optionalLine, optionalText, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { deleteSimple, type FaqRow, listFaqs, saveSimple } from "~/server/services/content.server";
import { moveRow } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/faqs";

export const middleware = [requireArea("content")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ rows: await listFaqs(getApp(context).db, { all: true }) });

const schema = z.object({ id: optionalId, question_bn: line("প্রশ্ন", { min: 3, max: 200 }), question_en: optionalLine("প্রশ্ন", 200), answer_bn: optionalText("উত্তর", 3000).refine((value) => value.length >= 2, "উত্তর লিখুন"), answer_en: optionalText("উত্তর", 3000), show_on_home: checkbox, is_visible: checkbox });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  const id = Number(form.get("id")) || 0;
  switch (form.get("intent")) {
    case "save": {
      const parsed = parseForm(schema, form);
      if (!parsed.ok) return checkFields(parsed.errors);
      const { id: rowId, ...values } = parsed.data;
      if (values.is_visible && values.answer_bn.includes("[মালিক")) return checkFields({ answer_bn: "[ ] চিহ্নের ভেতরের অংশ নিজের তথ্য দিয়ে বদলান, তারপর দেখান" });
      await saveSimple(app, actor, "faqs", rowId, values);
      return done("সেভ হয়েছে।");
    }
    case "move":
      await moveRow(app, "faqs", id, form.get("direction") === "up" ? "up" : "down");
      return done("ক্রম বদলেছে।");
    case "delete":
      await deleteSimple(app, actor, "faqs", id);
      return done("মুছে ফেলা হয়েছে।");
    default:
      return unknownAction();
  }
}

const FaqForm = ({ row }: { row?: FaqRow }) => {
  const id = row?.id ?? "new";
  return (
    <ActionForm intent="save" fields={{ id: row?.id }} clears={!row}>
      {({ errors, busy }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="প্রশ্ন" name="question_bn" id={`q-${id}`} defaultValue={row?.question_bn} error={errors.question_bn} />
          <TextField label="প্রশ্ন, ইংরেজিতে" name="question_en" id={`q-en-${id}`} defaultValue={row?.question_en} error={errors.question_en} />
          <TextArea label="উত্তর" name="answer_bn" id={`ans-${id}`} rows={4} defaultValue={row?.answer_bn} error={errors.answer_bn} />
          <TextArea label="উত্তর, ইংরেজিতে" name="answer_en" id={`ans-en-${id}`} rows={4} defaultValue={row?.answer_en} error={errors.answer_en} />
          <div><Check name="is_visible" label="ওয়েবসাইটে দেখান" defaultChecked={row ? row.is_visible === 1 : true} /><Check name="show_on_home" label="হোমপেজেও দেখান" defaultChecked={row?.show_on_home === 1} /></div>
          <Button className="self-end justify-self-start" disabled={busy}>সেভ করুন</Button>
        </div>
      )}
    </ActionForm>
  );
};

export default function Faqs({ loaderData: { rows } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="সাধারণ প্রশ্ন" />
      <Panel className="mb-5 py-1 sm:py-1">
        {rows.length ? rows.map((row, index) => (
          <div key={row.id} className="flex items-start gap-1 border-b border-line last:border-0">
            <div className="pt-3"><MoveButtons id={row.id} name={row.question_bn} first={index === 0} last={index === rows.length - 1} /></div>
            <div className="min-w-0 flex-1">
              <EditRow title={row.question_bn} tags={<>{row.answer_bn.includes("[মালিক") && <Tag tone="bad">আপনার তথ্য বাকি</Tag>}{row.show_on_home === 1 && <Tag tone="good">হোমপেজে</Tag>}{!row.is_visible && <Tag>লুকানো</Tag>}</>}>
                <FaqForm row={row} />
                <ActionForm intent="delete" fields={{ id: row.id }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask="প্রশ্নটি মুছে ফেলবেন?">মুছে ফেলুন</ConfirmButton>}</ActionForm>
              </EditRow>
            </div>
          </div>
        )) : <Empty title="কোনো প্রশ্ন নেই" />}
      </Panel>
      <Panel title="নতুন প্রশ্ন"><FaqForm /></Panel>
    </>
  );
}
