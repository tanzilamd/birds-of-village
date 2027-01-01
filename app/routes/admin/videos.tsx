import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useFetcher, useSearchParams } from "react-router";
import { z } from "zod";
import { ActionForm, AdminPages, ConfirmButton, EditRow, Empty, PageHead, Panel, SearchBar, Tag, withQuery } from "~/components/admin/parts";
import { Picker } from "~/components/admin/picker";
import { Button, buttonClass, Check, inputClass, Notice, SelectField, TextArea, TextField } from "~/components/ui";
import { formatDateTime, toDateInput } from "~/core/dates";
import { formatNumber } from "~/core/digits";
import { checkbox, idList, line, optionalDate, optionalId, optionalLine, optionalText, pageNumber, parseForm } from "~/core/validation";
import { parseYouTubeId, youTubeThumb, youTubeWatchUrl } from "~/core/youtube";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, failed, unknownAction } from "~/server/outcome.server";
import { audit } from "~/server/services/audit.server";
import { type AdminVideoRow, deleteVideo, listAdminVideos, saveVideo } from "~/server/services/content.server";
import { type PickerItem, pickerLists } from "~/server/services/products.server";
import { getSettings, saveSettings } from "~/server/services/settings.server";
import { listAllTaxonomy } from "~/server/services/taxonomy.server";
import { fetchVideoTitle, syncYouTube, youTubeStatus } from "~/server/services/youtube.server";
import type { Route } from "./+types/videos";

export const middleware = [requireArea("content")];

const PAGE_SIZE = 20;

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const page = pageNumber(url);
  const [list, topics, lists, status, settings] = await Promise.all([listAdminVideos(app, (url.searchParams.get("q") ?? "").slice(0, 80), page, PAGE_SIZE), listAllTaxonomy(app, "topics"), pickerLists(app), youTubeStatus(app), getSettings(app.db)]);
  return { ...list, page, topics: topics.map(({ id, name_bn }) => ({ id, name: name_bn })), products: lists.products, sync: { ...status, ...settings.youtube } };
}

const schema = z.object({
  id: optionalId, link: z.string(), titleBn: line("শিরোনাম", { min: 2, max: 200 }), titleEn: optionalLine("ইংরেজি শিরোনাম", 200), descriptionBn: optionalText("বিবরণ", 2000), topicId: optionalId, publishedAt: optionalDate, isFeatured: checkbox, isVisible: checkbox, products: idList,
});

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  switch (form.get("intent")) {
    case "save": {
      const parsed = parseForm(schema, form);
      if (!parsed.ok) return checkFields(parsed.errors);
      const { link, products, ...values } = parsed.data;
      const youtubeId = parseYouTubeId(link);
      if (!youtubeId) return checkFields({ link: "ইউটিউব ভিডিওর লিংক দিন" });
      return (await saveVideo(app, actor, { ...values, youtubeId, productIds: products })) ? done("ভিডিও সেভ হয়েছে।") : checkFields({ link: "এই ভিডিও আগে থেকেই আছে" });
    }
    case "delete":
      await deleteVideo(app, actor, Number(form.get("id")) || 0);
      return done("তালিকা থেকে সরানো হয়েছে। ইউটিউবে ভিডিওটি আগের মতোই আছে।");
    case "sync": {
      const result = await syncYouTube(app);
      if (!result.ok) return failed({ no_key: "YOUTUBE_API_KEY দেওয়া নেই।", no_channel: "চ্যানেলের ID ঠিক নেই। UC দিয়ে শুরু, ২৪ অক্ষর।", request_failed: "ইউটিউব থেকে উত্তর আসেনি। একটু পরে আবার চেষ্টা করুন।" }[result.reason]);
      await audit(app, actor, { action: "video.saved", entityType: "video", summary: `ইউটিউব থেকে ${result.added}টি নতুন` });
      return done(result.added ? `${formatNumber(result.added)}টি নতুন ভিডিও এসেছে।` : "নতুন কোনো ভিডিও নেই।");
    }
    case "sync-settings": {
      const channelId = String(form.get("channelId") ?? "").trim();
      if (channelId && !/^UC[\w-]{22}$/.test(channelId)) return checkFields({ channelId: "চ্যানেলের ID UC দিয়ে শুরু হয়, মোট ২৪ অক্ষর" });
      await saveSettings(app, actor, "youtube", { channelId, autoSync: form.get("autoSync") === "on", autoPublish: form.get("autoPublish") === "on" });
      return done("সেভ হয়েছে।");
    }
    case "title": {
      // Answers the "fill in the title" helper. A missing title is normal, for example with no connection.
      const id = parseYouTubeId(String(form.get("link") ?? ""));
      const title = id ? await fetchVideoTitle(id) : null;
      return title ? done(title) : failed("শিরোনাম আনা যায়নি। নিজে লিখে দিন।");
    }
    default:
      return unknownAction();
  }
}

function VideoForm({ row, topics, products, onDone }: { row?: AdminVideoRow; topics: Array<{ id: number; name: string }>; products: PickerItem[]; onDone?: () => void }) {
  const id = row?.id ?? "new";
  const [title, setTitle] = useState(row?.title_bn ?? "");
  const [link, setLink] = useState(row ? youTubeWatchUrl(row.youtube_id) : "");
  const helper = useFetcher<typeof action>();
  const [asked, setAsked] = useState("");
  const answer = helper.data;
  useEffect(() => {
    if (answer?.ok) setTitle((current) => current || answer.message);
  }, [answer]);
  const video = parseYouTubeId(link);
  const lookUp = () => {
    if (!video || title || asked === video) return;
    setAsked(video);
    void helper.submit({ intent: "title", link }, { method: "post" });
  };
  return (
    <ActionForm intent="save" fields={{ id: row?.id }} onDone={() => { if (!row) { setTitle(""); setLink(""); setAsked(""); } onDone?.(); }} clears={!row}>
      {({ errors, busy }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="ইউটিউব লিংক" name="link" id={`v-link-${id}`} value={link} onChange={(event) => setLink(event.target.value)} onBlur={lookUp} error={errors.link} required className="md:col-span-2" placeholder="https://youtu.be/…" hint={helper.state !== "idle" ? "শিরোনাম আনা হচ্ছে…" : answer && !answer.ok && !title ? answer.message : "লিংক দিলে শিরোনাম নিজে থেকে আসার চেষ্টা করবে"} />
          <TextField label="শিরোনাম" name="titleBn" id={`v-title-${id}`} value={title} onChange={(event) => setTitle(event.target.value)} error={errors.titleBn} required className="md:col-span-2" />
          <SelectField label="বিষয়" name="topicId" id={`v-topic-${id}`} defaultValue={row?.topic_id ?? ""}><option value="">বাছুন</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</SelectField>
          <TextField label="প্রকাশের তারিখ" name="publishedAt" id={`v-date-${id}`} type="date" defaultValue={toDateInput(row?.published_at)} error={errors.publishedAt} hint="তালিকায় নতুন-পুরোনো সাজাতে লাগে" />
          <TextField label="ইংরেজি শিরোনাম" name="titleEn" id={`v-title-en-${id}`} note="ঐচ্ছিক" defaultValue={row?.title_en} error={errors.titleEn} />
          <TextArea label="ছোট বিবরণ" name="descriptionBn" id={`v-text-${id}`} note="ঐচ্ছিক" rows={2} defaultValue={row?.description_bn} error={errors.descriptionBn} />
          <Picker label="এই ভিডিওর পণ্য" name="products" items={products} initial={row ? (JSON.parse(row.product_ids) as number[]) : []} hint="ভিডিওর পাতায় আর পণ্যের পাতায় দুজায়গাতেই দেখাবে" />
          <div className="space-y-2"><Check name="isFeatured" label="বাছাই করা ভিডিও" hint="হোমপেজে সবার আগে দেখাবে" defaultChecked={row?.is_featured === 1} /><Check name="isVisible" label="ওয়েবসাইটে দেখান" defaultChecked={row ? row.is_visible === 1 : true} /><Button disabled={busy} className="mt-2">সেভ করুন</Button></div>
        </div>
      )}
    </ActionForm>
  );
}

export default function Videos({ loaderData: { rows, total, page, topics, products, sync } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead title="ভিডিও" actions={<><Link to="/admin/topics" className={buttonClass("outline", "sm")}>বিষয় সাজান</Link><Button type="button" size="sm" onClick={() => setAdding(!adding)}>{adding ? "বন্ধ করুন" : "ভিডিও যোগ করুন"}</Button></>}>{formatNumber(total)}টি ভিডিও</PageHead>
      {adding && <Panel title="নতুন ভিডিও" className="mb-5"><VideoForm topics={topics} products={products} onDone={() => setAdding(false)} /></Panel>}
      <SearchBar placeholder="ভিডিওর শিরোনাম" />
      <Panel className="py-1 sm:py-1">
        {rows.length ? rows.map((row) => (
          <EditRow key={row.id} title={row.title_bn} meta={row.topic_bn || "বিষয় দেওয়া হয়নি"} lead={<img src={youTubeThumb(row.youtube_id, "mq")} alt="" loading="lazy" className="aspect-video w-24 shrink-0 rounded-[8px] bg-leaf-100 object-cover" />} tags={<>{row.is_featured === 1 && <Tag tone="warn">বাছাই</Tag>}{row.is_visible === 0 && <Tag>লুকানো</Tag>}</>}>
            <VideoForm row={row} topics={topics} products={products} />
            <ActionForm intent="delete" fields={{ id: row.id }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask="ভিডিওটি ওয়েবসাইটের তালিকা থেকে সরাবেন? ইউটিউবে কিছু হবে না।">তালিকা থেকে সরান</ConfirmButton>}</ActionForm>
          </EditRow>
        )) : <Empty title="কোনো ভিডিও মেলেনি" />}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />

      <Panel title="নতুন ভিডিও নিজে থেকে আনা (ঐচ্ছিক)" text="YouTube Data API-র একটি key দিলে চ্যানেলের নতুন ভিডিও ছয় ঘণ্টা পরপর এই তালিকায় আসবে। না দিলেও উপরের বোতামে লিংক দিয়ে সব কাজ চলবে।" className="mt-8">
        {!sync.hasKey && <Notice tone="info" className="mb-4">এখন <code>YOUTUBE_API_KEY</code> দেওয়া নেই। কীভাবে দেবেন, Cloudflare ম্যানুয়ালে লেখা আছে।</Notice>}
        <ActionForm intent="sync-settings">
          {({ errors, busy }) => (
            <div className="space-y-3">
              <label className="block max-w-md"><span className="mb-1 block font-semibold">চ্যানেলের ID</span><input name="channelId" defaultValue={sync.channelId} className={inputClass} />{errors.channelId && <span className="mt-1 block font-semibold text-danger">{errors.channelId}</span>}</label>
              <Check name="autoSync" label="নতুন ভিডিও নিজে থেকে আনুন" defaultChecked={sync.autoSync} disabled={!sync.hasKey} />
              <Check name="autoPublish" label="আনার সঙ্গে সঙ্গে ওয়েবসাইটে দেখান" hint="টিক না দিলে লুকানো থাকবে, আপনি দেখে চালু করবেন" defaultChecked={sync.autoPublish} disabled={!sync.hasKey} />
              <Button variant="outline" size="sm" disabled={busy}>সেভ করুন</Button>
            </div>
          )}
        </ActionForm>
        {sync.hasKey && <ActionForm intent="sync" className="mt-4 border-t border-line pt-4">{({ busy }) => <Button variant="outline" size="sm" disabled={busy}><RefreshCw size={16} aria-hidden />{busy ? "আনা হচ্ছে…" : "এখনই আনুন"}</Button>}</ActionForm>}
        {sync.last && <p className="mt-3 text-[0.95rem] text-ink-soft">শেষবার {formatDateTime(sync.last.at)}, {sync.last.ok ? "ঠিকমতো এসেছে" : `আসেনি (${sync.last.detail ?? ""})`}</p>}
      </Panel>
    </>
  );
}
