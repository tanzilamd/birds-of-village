import { ExternalLink, Trash2 } from "lucide-react";
import { redirect } from "react-router";
import { z } from "zod";
import { Editor } from "~/components/admin/editor";
import { ImageField } from "~/components/admin/image-field";
import { ActionForm, ConfirmButton, FoldPanel, PageHead, Panel, PublishTag, SaveBar } from "~/components/admin/parts";
import { Picker } from "~/components/admin/picker";
import { Button, buttonClass, Notice, SelectField, TextArea, TextField } from "~/components/ui";
import { idList, line, mediaId, optionalId, optionalLine, optionalText, parseForm, slugField } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, notFound, unknownAction } from "~/server/outcome.server";
import { type ArticleRow, deleteArticle, getArticleForEdit, REVIEW_LABEL, saveArticle } from "~/server/services/content.server";
import { pickerLists } from "~/server/services/products.server";
import { listAllTaxonomy } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/article";

export const middleware = [requireArea("content")];

const BLANK: ArticleRow = {
  id: 0, kind: "guide", slug: "", title_bn: "", title_en: "", excerpt_bn: "", excerpt_en: "", body_bn: "", body_en: "", topic_id: null, media_id: null, status: "draft", review_status: "needs_review", sources: "", seo_title: "", seo_description: "",
  created_at: 0, updated_at: 0, published_at: null,
};

export async function loader({ context, params }: Route.LoaderArgs) {
  const app = getApp(context);
  const isNew = params.id === undefined;
  const [detail, topics, lists] = await Promise.all([isNew ? { article: BLANK, image: null, productIds: [], videoIds: [] } : getArticleForEdit(app, Number(params.id) || 0), listAllTaxonomy(app, "topics"), pickerLists(app)]);
  if (!detail) throw notFound();
  return { ...detail, isNew, topics: topics.map(({ id, name_bn }) => ({ id, name: name_bn })), lists: { products: lists.products, videos: lists.videos }, reviews: Object.entries(REVIEW_LABEL) };
}

const schema = z.object({
  status: z.enum(["draft", "published", "archived"]), kind: z.enum(["guide", "blog"]), titleBn: line("শিরোনাম", { min: 3, max: 160 }), titleEn: optionalLine("ইংরেজি শিরোনাম", 160), excerptBn: optionalLine("সারকথা", 300), excerptEn: optionalLine("সারকথা", 300),
  bodyBn: optionalText("লেখা", 60_000), bodyEn: optionalText("লেখা", 60_000), topicId: optionalId, mediaId, reviewStatus: z.enum(["needs_review", "owner_reviewed", "vet_reviewed"]), sources: optionalText("সূত্র", 4000), slug: slugField,
  seoTitle: optionalLine("Google শিরোনাম", 90), seoDescription: optionalLine("Google বর্ণনা", 200), products: idList, videos: idList,
}).refine((value) => value.status !== "published" || value.bodyBn.length >= 50, { path: ["bodyBn"], message: "প্রকাশ করতে অন্তত কয়েক লাইন লিখুন" });

export async function action({ context, params, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const id = params.id === undefined ? null : Number(params.id) || 0;
  const form = await request.formData();
  if (form.get("intent") === "delete" && id) {
    await deleteArticle(app, actor, id);
    throw redirect("/admin/articles");
  }
  if (form.get("intent") !== "save") return unknownAction();
  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  if (id && !(await getArticleForEdit(app, id))) throw notFound();
  const { products, videos, ...values } = parsed.data;
  const saved = await saveArticle(app, actor, { ...values, id, productIds: products, videoIds: videos });
  if (id === null) throw redirect(`/admin/articles/${saved.id}`);
  return done(values.status === "published" ? "সেভ হয়েছে। ওয়েবসাইটে দেখা যাচ্ছে।" : "সেভ হয়েছে। এখন ওয়েবসাইটে দেখা যাচ্ছে না।");
}

export default function ArticlePage({ loaderData }: Route.ComponentProps) {
  const { article, image, productIds, videoIds, isNew, topics, lists, reviews } = loaderData;
  const live = article.status === "published";
  return (
    <>
      <PageHead
        title={isNew ? "নতুন লেখা" : article.title_bn} back={{ to: "/admin/articles", label: "গাইড ও ব্লগ" }}
        actions={!isNew && <><PublishTag status={article.status} /><a href={`/${article.kind === "guide" ? "guides" : "blog"}/${article.slug}`} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}>{live ? "ওয়েবসাইটে দেখুন" : "আগে দেখে নিন"}<ExternalLink size={15} aria-hidden /></a></>}
      />
      <ActionForm intent="save" key={article.id}>
        {({ errors, busy }) => (
          <>
            {!live && <button name="status" value="draft" className="sr-only" tabIndex={-1} aria-hidden="true" />}
            <div className="space-y-5">
              <Panel>
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="শিরোনাম" name="titleBn" className="md:col-span-2" defaultValue={article.title_bn} error={errors.titleBn} required />
                  <SelectField label="ধরন" name="kind" defaultValue={article.kind}><option value="guide">গাইড (কীভাবে করবেন)</option><option value="blog">ব্লগ (খবর ও অভিজ্ঞতা)</option></SelectField>
                  <SelectField label="বিষয়" name="topicId" defaultValue={article.topic_id ?? ""}><option value="">বাছুন</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</SelectField>
                  <TextArea label="সারকথা" name="excerptBn" rows={2} className="md:col-span-2" defaultValue={article.excerpt_bn} error={errors.excerptBn} hint="তালিকায় শিরোনামের নিচে দেখায়। এক-দুই লাইন।" />
                </div>
              </Panel>
              <Panel><Editor label="লেখা" name="bodyBn" defaultValue={article.body_bn} rows={20} error={errors.bodyBn} hint="লেখা বাছাই করে উপরের বোতাম চাপুন। ভিডিও বা পণ্য বসাতে বোতাম থেকে লিংক দিন।" /></Panel>
              <Panel title="তথ্য যাচাই" text="পাখির স্বাস্থ্য নিয়ে লেখায় এটি খুব জরুরি। পাতায় কাস্টমারও এই অবস্থা দেখেন।">
                <Notice tone="warn" className="mb-4">ওষুধের নাম-মাত্রা, রোগনির্ণয় বা চিকিৎসার পরামর্শ লিখবেন না। অসুস্থ পাখির জন্য ভেটেরিনারিয়ানের কাছে যেতে বলুন।</Notice>
                <div className="grid gap-4 md:grid-cols-2">
                  <SelectField label="যাচাইয়ের অবস্থা" name="reviewStatus" defaultValue={article.review_status}>{reviews.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
                  <TextArea label="সূত্র" name="sources" rows={4} defaultValue={article.sources} error={errors.sources} hint="প্রতি লাইনে একটি: নাম আর লিংক" />
                </div>
              </Panel>
              <Panel title="ছবি ও সঙ্গে যা দেখাবেন">
                <div className="grid gap-6 md:grid-cols-3">
                  <ImageField label="মূল ছবি" name="mediaId" initial={image ? [image] : []} alt={article.title_bn} />
                  <Picker label="ভিডিও" name="videos" items={lists.videos} initial={videoIds} />
                  <Picker label="পণ্য" name="products" items={lists.products} initial={productIds} />
                </div>
              </Panel>
              <FoldPanel title="ইংরেজি লেখা ও Google" open={Boolean(errors.slug || errors.titleEn || errors.seoTitle || errors.seoDescription || errors.bodyEn)}>
                <div className="space-y-4">
                  <TextField label="ইংরেজি শিরোনাম" name="titleEn" defaultValue={article.title_en} error={errors.titleEn} />
                  <TextArea label="ইংরেজি সারকথা" name="excerptEn" rows={2} defaultValue={article.excerpt_en} error={errors.excerptEn} />
                  <Editor label="ইংরেজি লেখা" name="bodyEn" defaultValue={article.body_en} rows={10} error={errors.bodyEn} hint="ফাঁকা থাকলে ইংরেজি পাতাতেও বাংলা লেখা দেখাবে" />
                  <TextField label="ওয়েব ঠিকানা" name="slug" defaultValue={article.slug} error={errors.slug} hint="ফাঁকা রাখলে শিরোনাম থেকে তৈরি হবে। প্রকাশের পর না বদলানোই ভালো।" />
                  <TextField label="Google শিরোনাম" name="seoTitle" defaultValue={article.seo_title} error={errors.seoTitle} hint="ফাঁকা থাকলে শিরোনামটাই" />
                  <TextArea label="Google বর্ণনা" name="seoDescription" rows={2} defaultValue={article.seo_description} error={errors.seoDescription} hint="ফাঁকা থাকলে সারকথা" />
                </div>
              </FoldPanel>
            </div>
            <SaveBar busy={busy} label={live ? "সেভ করুন" : "প্রকাশ করুন"} name="status" value="published"><Button name="status" value="draft" variant="outline" disabled={busy}>{live ? "লুকিয়ে রাখুন" : "খসড়া রাখুন"}</Button></SaveBar>
          </>
        )}
      </ActionForm>
      {!isNew && <ActionForm intent="delete" className="mt-8 border-t border-line pt-5">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask={`"${article.title_bn}" চিরতরে মুছে ফেলবেন?`}><Trash2 size={16} aria-hidden />লেখাটি মুছুন</ConfirmButton>}</ActionForm>}
    </>
  );
}
