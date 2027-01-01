import { Copy, ExternalLink, Trash2 } from "lucide-react";
import { Link, redirect } from "react-router";
import { z } from "zod";
import { Editor } from "~/components/admin/editor";
import { ImageField } from "~/components/admin/image-field";
import { ActionForm, ConfirmButton, FoldPanel, PageHead, Panel, PublishTag, SaveBar } from "~/components/admin/parts";
import { Picker } from "~/components/admin/picker";
import { VariantRows } from "~/components/admin/variant-rows";
import { BirdFace, isBird } from "~/components/art/birds";
import { Button, buttonClass, Check, SelectField, TextArea, TextField } from "~/components/ui";
import { formatNumber } from "~/core/digits";
import { checkbox, idList, jsonList, line, optionalId, optionalLine, optionalNumber, optionalText, parseForm, slugField } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, failed, notFound, unknownAction } from "~/server/outcome.server";
import { deleteProduct, duplicateProduct, getProductForEdit, pickerLists, type ProductForEdit, saveProduct } from "~/server/services/products.server";
import { listAllTaxonomy } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/product";

export const middleware = [requireArea("catalog")];

const BLANK: ProductForEdit = {
  product: {
    id: 0, slug: "", name_bn: "", name_en: "", summary_bn: "", summary_en: "", description_bn: "", description_en: "", category_id: null, status: "draft", is_featured: 0, ingredients_bn: "", ingredients_en: "", ingredients_verified: 0,
    usage_bn: "", usage_en: "", usage_verified: 0, species_verified: 0, seo_title: "", seo_description: "", created_at: 0, updated_at: 0, published_at: null,
  },
  variants: [], images: [], speciesIds: [], relatedIds: [], videoIds: [], articleIds: [], timesOrdered: 0,
};

export async function loader({ context, params }: Route.LoaderArgs) {
  const app = getApp(context);
  const isNew = params.id === undefined;
  const [detail, categories, species, lists] = await Promise.all([isNew ? BLANK : getProductForEdit(app, Number(params.id) || 0), listAllTaxonomy(app, "categories"), listAllTaxonomy(app, "species"), pickerLists(app)]);
  if (!detail) throw notFound();
  const short = (rows: typeof categories) => rows.map(({ id, name_bn, art }) => ({ id, name: name_bn, art }));
  return { detail, isNew, categories: short(categories), species: short(species), lists: { ...lists, products: lists.products.filter((item) => item.id !== detail.product.id) } };
}

/** An empty price or stock box counts as 0, so a half-finished product can be kept as a draft. */
const amount = (label: string, max = 10_000_000) => optionalNumber(label, { max }).transform((value) => value ?? 0);
const variant = z.object({
  id: z.number().int().positive().nullable(), stockWas: z.number().int().nullable(), sku: optionalLine("SKU", 40), labelBn: optionalLine("সাইজ", 60), labelEn: optionalLine("সাইজ", 60),
  price: amount("দাম"), salePrice: optionalNumber("ছাড়ের দাম"), stock: amount("স্টক", 1_000_000), lowStockThreshold: amount("সতর্কতার সীমা", 100_000), isActive: z.boolean(),
});
const schema = z.object({
  status: z.enum(["draft", "published", "archived"]), nameBn: line("পণ্যের নাম", { min: 2, max: 120 }), nameEn: optionalLine("ইংরেজি নাম", 120), summaryBn: optionalLine("ছোট পরিচয়", 200), summaryEn: optionalLine("ছোট পরিচয়", 200),
  descriptionBn: optionalText("বিবরণ"), descriptionEn: optionalText("বিবরণ"), categoryId: optionalId, isFeatured: checkbox, slug: slugField, seoTitle: optionalLine("Google শিরোনাম", 90), seoDescription: optionalLine("Google বর্ণনা", 200),
  ingredientsBn: optionalText("উপাদান", 3000), ingredientsEn: optionalText("উপাদান", 3000), ingredientsVerified: checkbox, usageBn: optionalText("ব্যবহারবিধি", 3000), usageEn: optionalText("ব্যবহারবিধি", 3000), usageVerified: checkbox, speciesVerified: checkbox,
  species: idList, related: idList, videos: idList, articles: idList, media: z.preprocess((value) => value ?? [], z.array(z.string().regex(/^[a-z0-9]{16}$/)).max(12, "সর্বোচ্চ ১২টি ছবি দেওয়া যাবে")), variants: jsonList(variant, 40),
});

export async function action({ context, params, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const id = params.id === undefined ? null : Number(params.id) || 0;
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "duplicate" && id) {
    const copy = await duplicateProduct(app, actor, id);
    if (!copy) throw notFound();
    throw redirect(`/admin/products/${copy}`);
  }
  if (intent === "delete" && id) {
    if ((await deleteProduct(app, actor, id)) === "archived") return done("এই পণ্যের অর্ডার আছে, তাই মোছা হয়নি। আর্কাইভ করা হয়েছে, দোকানে আর দেখা যাবে না।");
    throw redirect("/admin/products");
  }
  if (intent !== "save") return unknownAction();

  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  const { species, related, videos, articles, media, ...values } = parsed.data;
  const result = await saveProduct(app, actor, { ...values, id, speciesIds: species, relatedIds: related, videoIds: videos, articleIds: articles, mediaIds: media });
  if (!result.ok) return result.field === "_form" ? failed(result.message) : checkFields({ [result.field]: result.message, _form: result.message });
  if (id === null) throw redirect(`/admin/products/${result.id}`);
  return done(values.status === "published" ? "সেভ হয়েছে। দোকানে নতুন তথ্য দেখা যাচ্ছে।" : "সেভ হয়েছে। এখন দোকানে দেখা যাচ্ছে না।");
}

export default function ProductPage({ loaderData }: Route.ComponentProps) {
  // Starting afresh after every save gives new sizes their real ID and shows the stock as it is now.
  return <ProductForm key={`${loaderData.detail.product.id}-${loaderData.detail.product.updated_at}`} {...loaderData} />;
}

function ProductForm({ detail, isNew, categories, species, lists }: Route.ComponentProps["loaderData"]) {
  const { product } = detail;
  const live = product.status === "published";
  return (
    <>
      <PageHead
        title={isNew ? "নতুন পণ্য" : product.name_bn} back={{ to: "/admin/products", label: "সব পণ্য" }}
        actions={!isNew && <><PublishTag status={product.status} /><a href={`/product/${product.slug}`} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}>{live ? "দোকানে দেখুন" : "আগে দেখে নিন"}<ExternalLink size={15} aria-hidden /></a></>}
      />
      <ActionForm intent="save">
        {({ errors, busy }) => (
          <>
            {/* The Enter key presses the first button in a form. For an unpublished product that must never mean "publish". */}
            {!live && <button name="status" value="draft" className="sr-only" tabIndex={-1} aria-hidden="true" />}
            <div className="space-y-5">
              <Panel title="নাম ও পরিচয়">
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="পণ্যের নাম" name="nameBn" defaultValue={product.name_bn} error={errors.nameBn} required placeholder="যেমন: বাজরিগার দানা মিক্স" />
                  <SelectField label="ক্যাটাগরি" name="categoryId" defaultValue={product.category_id ?? ""}><option value="">বাছুন</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField>
                  <TextField label="এক লাইনের পরিচয়" name="summaryBn" className="md:col-span-2" defaultValue={product.summary_bn} error={errors.summaryBn} hint="নামের ঠিক নিচে দেখা যাবে" maxLength={200} />
                </div>
                <fieldset className="mt-4">
                  <legend className="mb-2 font-semibold">কোন পাখির জন্য</legend>
                  <div className="flex flex-wrap gap-2">
                    {species.map((bird) => (
                      <label key={bird.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-line py-1 pr-4 pl-2 has-checked:border-leaf-700 has-checked:bg-leaf-50 has-focus-visible:outline-3 has-focus-visible:outline-millet-500">
                        <input type="checkbox" name="species[]" value={bird.id} defaultChecked={detail.speciesIds.includes(bird.id)} className="sr-only" />{isBird(bird.art) && <BirdFace kind={bird.art} className="size-8" />}{bird.name}
                      </label>
                    ))}
                  </div>
                  <Check name="speciesVerified" defaultChecked={product.species_verified === 1} label="আমি নিশ্চিত, এই পাখিগুলোর জন্য এটি উপযুক্ত" hint="টিক দিলেই কেবল কাস্টমার পাখির তালিকা দেখবেন" className="mt-3" />
                </fieldset>
              </Panel>

              <Panel title="সাইজ, দাম ও স্টক" text="দাম টাকায়, শুধু সংখ্যা লিখুন।"><VariantRows initial={detail.variants} errors={errors} /></Panel>

              <Panel title="ছবি"><ImageField label="পণ্যের ছবি" name="media[]" multiple initial={detail.images} alt={product.name_bn} hint="দিনের আলোয় তোলা চারকোনা ছবি সবচেয়ে ভালো। বড় ছবি নিজে থেকেই ছোট হয়ে যাবে। ছবি না থাকলে একটি আঁকা ছবি দেখাবে।" />{errors.media && <p className="mt-2 font-semibold text-danger">{errors.media}</p>}</Panel>

              <Panel title="বিবরণ"><Editor label="বিস্তারিত বিবরণ" name="descriptionBn" defaultValue={product.description_bn} rows={9} error={errors.descriptionBn} /></Panel>

              <Panel title="যাচাই করা তথ্য" text="টিক না দেওয়া পর্যন্ত এই লেখাগুলো কাস্টমার দেখবেন না। নিশ্চিত না হয়ে টিক দেবেন না।">
                <div className="grid gap-6 md:grid-cols-2">
                  <div><TextArea label="উপাদান" name="ingredientsBn" rows={5} defaultValue={product.ingredients_bn} error={errors.ingredientsBn} hint="প্যাকেটে বা নিজের মিশ্রণে যা যা আছে" /><Check name="ingredientsVerified" defaultChecked={product.ingredients_verified === 1} label="উপাদান মিলিয়ে দেখেছি" className="mt-2" /></div>
                  <div><TextArea label="ব্যবহারবিধি" name="usageBn" rows={5} defaultValue={product.usage_bn} error={errors.usageBn} hint="ওষুধের মাত্রা বা চিকিৎসার দাবি লিখবেন না" /><Check name="usageVerified" defaultChecked={product.usage_verified === 1} label="ব্যবহারবিধি মিলিয়ে দেখেছি" className="mt-2" /></div>
                </div>
              </Panel>

              <Panel title="সঙ্গে যা দেখাবেন">
                <div className="grid gap-6 md:grid-cols-3">
                  <Picker label="সম্পর্কিত পণ্য" name="related" items={lists.products} initial={detail.relatedIds} empty="ফাঁকা থাকলে একই ধরনের পণ্য দেখাবে।" />
                  <Picker label="ভিডিও" name="videos" items={lists.videos} initial={detail.videoIds} />
                  <Picker label="গাইড" name="articles" items={lists.articles} initial={detail.articleIds} />
                </div>
                <Check name="isFeatured" defaultChecked={product.is_featured === 1} label="হোমপেজে বাছাই করা পণ্য হিসেবে দেখান" className="mt-5 border-t border-line pt-4" />
              </Panel>

              <FoldPanel title="ইংরেজি লেখা ও Google" open={Boolean(errors.slug || errors.nameEn || errors.seoTitle || errors.seoDescription)}>
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="ইংরেজি নাম" name="nameEn" defaultValue={product.name_en} error={errors.nameEn} hint="ফাঁকা থাকলে ইংরেজি পাতাতেও বাংলা দেখাবে" />
                  <TextField label="ইংরেজি পরিচয়" name="summaryEn" defaultValue={product.summary_en} error={errors.summaryEn} />
                  <TextArea label="ইংরেজি বিবরণ" name="descriptionEn" rows={4} className="md:col-span-2" defaultValue={product.description_en} error={errors.descriptionEn} />
                  <TextArea label="উপাদান, ইংরেজিতে" name="ingredientsEn" rows={2} defaultValue={product.ingredients_en} error={errors.ingredientsEn} />
                  <TextArea label="ব্যবহারবিধি, ইংরেজিতে" name="usageEn" rows={2} defaultValue={product.usage_en} error={errors.usageEn} />
                  <TextField label="ওয়েব ঠিকানা" name="slug" defaultValue={product.slug} error={errors.slug} hint="ফাঁকা রাখলে নাম থেকে তৈরি হবে। প্রকাশের পর না বদলানোই ভালো, কারণ পুরোনো লিংক আর কাজ করবে না।" placeholder="budgerigar-seed-mix" />
                  <TextField label="Google শিরোনাম" name="seoTitle" defaultValue={product.seo_title} error={errors.seoTitle} hint="ফাঁকা থাকলে পণ্যের নাম" />
                  <TextArea label="Google বর্ণনা" name="seoDescription" rows={2} className="md:col-span-2" defaultValue={product.seo_description} error={errors.seoDescription} hint="ফাঁকা থাকলে এক লাইনের পরিচয়" />
                </div>
              </FoldPanel>
            </div>
            <SaveBar busy={busy} label={live ? "সেভ করুন" : "প্রকাশ করুন"} name="status" value="published"><Button name="status" value="draft" variant="outline" disabled={busy}>{live ? "লুকিয়ে রাখুন" : "খসড়া রাখুন"}</Button></SaveBar>
          </>
        )}
      </ActionForm>

      {!isNew && (
        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <ActionForm intent="duplicate">{({ busy }) => <Button variant="outline" size="sm" disabled={busy}><Copy size={16} aria-hidden />কপি করে নতুন পণ্য</Button>}</ActionForm>
          <ActionForm intent="delete">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask={detail.timesOrdered ? "এই পণ্যের অর্ডার আছে, তাই এটি মোছা যাবে না। আর্কাইভ করবেন?" : `"${product.name_bn}" চিরতরে মুছে ফেলবেন?`}><Trash2 size={16} aria-hidden />{detail.timesOrdered ? "আর্কাইভ করুন" : "পণ্য মুছুন"}</ConfirmButton>}</ActionForm>
          {detail.timesOrdered > 0 && <span className="text-ink-soft">এ পর্যন্ত {formatNumber(detail.timesOrdered)}টি অর্ডারে গেছে।</span>}
          <Link to={`/admin/inventory/history?product=${product.id}`} className="ml-auto text-leaf-700 underline underline-offset-4">স্টকের ইতিহাস</Link>
        </div>
      )}
    </>
  );
}
