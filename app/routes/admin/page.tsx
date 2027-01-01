import { ExternalLink } from "lucide-react";
import { z } from "zod";
import { Editor } from "~/components/admin/editor";
import { ActionForm, PageHead, Panel, SaveBar, Tag } from "~/components/admin/parts";
import { buttonClass, Check, Notice, TextField } from "~/components/ui";
import { checkbox, line, optionalLine, optionalText, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, notFound } from "~/server/outcome.server";
import { getPage, saveSimple } from "~/server/services/content.server";
import type { Route } from "./+types/page";

export const middleware = [requireArea("content")];

export async function loader({ context, params }: Route.LoaderArgs) {
  const page = await getPage(getApp(context).db, params.slug, { includeHidden: true });
  if (!page) throw notFound();
  return { page };
}

const schema = z.object({ title_bn: line("শিরোনাম", { min: 2, max: 120 }), title_en: optionalLine("শিরোনাম", 120), body_bn: optionalText("লেখা", 60_000), body_en: optionalText("লেখা", 60_000), is_published: checkbox });

export async function action({ context, params, request }: Route.ActionArgs) {
  const app = getApp(context);
  if (!(await getPage(app.db, params.slug, { includeHidden: true }))) throw notFound();
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  // Drafts mark every business decision with "[মালিক …]". Those must be answered before customers see the page.
  if (parsed.data.is_published && parsed.data.body_bn.includes("[মালিক")) return checkFields({ body_bn: "[মালিক …] লেখা জায়গাগুলোতে আগে নিজের সিদ্ধান্ত লিখুন, তারপর প্রকাশ করুন" });
  await saveSimple(app, getAdmin(context), "pages", params.slug, { ...parsed.data, updated_at: app.now });
  return done(parsed.data.is_published ? "সেভ হয়েছে। ওয়েবসাইটে দেখা যাচ্ছে।" : "সেভ হয়েছে। এখন ওয়েবসাইটে দেখা যাচ্ছে না।");
}

export default function InfoPage({ loaderData: { page } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title={page.title_bn} back={{ to: "/admin/pages", label: "তথ্যের পাতা" }} actions={<>{page.is_published ? <Tag tone="good">প্রকাশিত</Tag> : <Tag tone="warn">খসড়া</Tag>}<a href={`/p/${page.slug}`} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}>দেখুন<ExternalLink size={15} aria-hidden /></a></>} />
      {page.owner_note && !page.is_published && <Notice tone="warn" className="mb-5" title="প্রকাশের আগে দেখে নিন">{page.owner_note}</Notice>}
      <ActionForm intent="save" key={page.slug}>
        {({ errors, busy }) => (
          <>
            <div className="space-y-5">
              <Panel><div className="space-y-4"><TextField label="শিরোনাম" name="title_bn" defaultValue={page.title_bn} error={errors.title_bn} /><Editor label="লেখা" name="body_bn" defaultValue={page.body_bn} rows={18} error={errors.body_bn} /></div></Panel>
              <Panel title="ইংরেজি (ঐচ্ছিক)"><div className="space-y-4"><TextField label="ইংরেজি শিরোনাম" name="title_en" defaultValue={page.title_en} error={errors.title_en} /><Editor label="ইংরেজি লেখা" name="body_en" defaultValue={page.body_en} rows={9} error={errors.body_en} /></div></Panel>
            </div>
            <SaveBar busy={busy}><Check name="is_published" label="ওয়েবসাইটে প্রকাশ করুন" defaultChecked={page.is_published === 1} /></SaveBar>
          </>
        )}
      </ActionForm>
    </>
  );
}
