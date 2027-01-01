import type { MediaRef } from "~/core/media";
import { slugify } from "~/core/text";
import type { AdminUser, App } from "../context.server";
import { constraintFailed, type Db, type SqlValue } from "../db.server";
import { mediaJson, parseMedia } from "../media-ref.server";
import { audit, auditStatement } from "./audit.server";
import { type ProductCard, productsByIds } from "./catalog.server";
import { freeSlug } from "./products.server";
import { addSearch, articleSearchText, videoSearchText } from "./search.server";

// ---------------------------------------------------------------------------------
// Topics
// ---------------------------------------------------------------------------------

export interface Topic {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  guides: number;
  videos: number;
}

export const listTopics = (db: Db) =>
  db.all<Topic>(
    `SELECT t.id, t.slug, t.name_bn, t.name_en,
            (SELECT COUNT(*) FROM articles a WHERE a.topic_id = t.id AND a.status = 'published' AND a.kind = 'guide') AS guides,
            (SELECT COUNT(*) FROM videos v WHERE v.topic_id = t.id AND v.is_visible = 1) AS videos
     FROM topics t WHERE t.is_visible = 1 ORDER BY t.sort_order, t.id`,
  );

// ---------------------------------------------------------------------------------
// Guides and blog posts
// ---------------------------------------------------------------------------------

export type ArticleKind = "guide" | "blog";
export type ReviewStatus = "needs_review" | "owner_reviewed" | "vet_reviewed";

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  needs_review: "যাচাই বাকি", owner_reviewed: "মালিক যাচাই করেছেন", vet_reviewed: "ভেটেরিনারিয়ান যাচাই করেছেন",
};

export interface ArticleCard {
  id: number;
  kind: ArticleKind;
  slug: string;
  title_bn: string;
  title_en: string;
  excerpt_bn: string;
  excerpt_en: string;
  topic_bn: string;
  topic_en: string;
  topic_slug: string;
  review_status: ReviewStatus;
  published_at: number | null;
  updated_at: number;
  image: MediaRef | null;
}

const ARTICLE_COLUMNS = `a.id, a.kind, a.slug, a.title_bn, a.title_en, a.excerpt_bn, a.excerpt_en, COALESCE(t.name_bn, '') AS topic_bn, COALESCE(t.name_en, '') AS topic_en, COALESCE(t.slug, '') AS topic_slug,
  a.review_status, a.published_at, a.updated_at, ${mediaJson("m")} AS image`;
const ARTICLE_FROM = "FROM articles a LEFT JOIN topics t ON t.id = a.topic_id LEFT JOIN media m ON m.id = a.media_id";

const toArticle = <T extends { image: string | null }>(row: T) => ({ ...row, image: parseMedia(row.image) });

export async function listArticles(app: App, options: { kind: ArticleKind | null; topic?: string; query?: string; page?: number; pageSize?: number }): Promise<{ articles: ArticleCard[]; total: number }> {
  const { page = 1, pageSize = 12 } = options;
  const where = ["a.status = 'published'"];
  const params: SqlValue[] = [];
  if (options.kind) {
    where.push("a.kind = ?");
    params.push(options.kind);
  }
  if (options.topic) {
    where.push("t.slug = ?");
    params.push(options.topic);
  }
  addSearch(where, params, "a.search_text", options.query ?? "");
  const filter = `${ARTICLE_FROM} WHERE ${where.join(" AND ")}`;
  const [rows, totals] = await app.db.readAll<[Array<Omit<ArticleCard, "image"> & { image: string | null }>, Array<{ n: number }>]>([
    app.db.stmt(`SELECT ${ARTICLE_COLUMNS} ${filter} ORDER BY a.published_at DESC, a.id DESC LIMIT ? OFFSET ?`, ...params, pageSize, (page - 1) * pageSize),
    app.db.stmt(`SELECT COUNT(*) AS n ${filter}`, ...params),
  ]);
  return { articles: rows.map(toArticle), total: totals[0]?.n ?? 0 };
}

export interface ArticleRow {
  id: number;
  kind: ArticleKind;
  slug: string;
  title_bn: string;
  title_en: string;
  excerpt_bn: string;
  excerpt_en: string;
  body_bn: string;
  body_en: string;
  topic_id: number | null;
  media_id: string | null;
  status: "draft" | "published" | "archived";
  review_status: ReviewStatus;
  sources: string;
  seo_title: string;
  seo_description: string;
  created_at: number;
  updated_at: number;
  published_at: number | null;
}

export interface ArticleDetail {
  article: ArticleRow;
  topic: { slug: string; name_bn: string; name_en: string } | null;
  image: MediaRef | null;
  products: ProductCard[];
  videos: VideoCard[];
  more: ArticleCard[];
}

export async function getArticle(app: App, kind: ArticleKind, slug: string, options: { includeHidden?: boolean } = {}): Promise<ArticleDetail | null> {
  const { db } = app;
  const article = await db.first<ArticleRow>(`SELECT * FROM articles WHERE kind = ? AND slug = ? ${options.includeHidden ? "" : "AND status = 'published'"}`, kind, slug);
  if (!article) return null;
  const [topics, images, products, videos, more] = await db.readAll<[NonNullable<ArticleDetail["topic"]>[], Array<{ image: string }>, Array<{ id: number }>, VideoRow[], Array<Omit<ArticleCard, "image"> & { image: string | null }>]>([
    db.stmt("SELECT slug, name_bn, name_en FROM topics WHERE id = ?", article.topic_id),
    db.stmt(`SELECT ${mediaJson("m")} AS image FROM media m WHERE m.id = ?`, article.media_id),
    db.stmt("SELECT product_id AS id FROM article_products WHERE article_id = ?", article.id),
    db.stmt(`SELECT ${VIDEO_COLUMNS} ${VIDEO_FROM} JOIN article_videos x ON x.video_id = v.id WHERE x.article_id = ? AND v.is_visible = 1 ORDER BY v.published_at DESC`, article.id),
    db.stmt(`SELECT ${ARTICLE_COLUMNS} ${ARTICLE_FROM} WHERE a.status = 'published' AND a.kind = ? AND a.id <> ? ORDER BY (a.topic_id IS ?) DESC, a.published_at DESC LIMIT 3`, kind, article.id, article.topic_id),
  ]);
  return {
    article, topic: topics[0] ?? null, image: parseMedia(images[0]?.image), videos, more: more.map(toArticle),
    products: await productsByIds(app, products.map((row) => row.id)),
  };
}

export async function articlesForProduct(app: App, productId: number): Promise<ArticleCard[]> {
  const rows = await app.db.all<Omit<ArticleCard, "image"> & { image: string | null }>(
    `SELECT ${ARTICLE_COLUMNS} ${ARTICLE_FROM} JOIN article_products x ON x.article_id = a.id WHERE x.product_id = ? AND a.status = 'published' ORDER BY a.published_at DESC LIMIT 4`,
    productId,
  );
  return rows.map(toArticle);
}

export interface ArticleInput {
  id: number | null;
  kind: ArticleKind;
  slug: string;
  titleBn: string;
  titleEn: string;
  excerptBn: string;
  excerptEn: string;
  bodyBn: string;
  bodyEn: string;
  topicId: number | null;
  mediaId: string | null;
  status: "draft" | "published" | "archived";
  reviewStatus: ReviewStatus;
  sources: string;
  seoTitle: string;
  seoDescription: string;
  productIds: number[];
  videoIds: number[];
}

export async function saveArticle(app: App, actor: AdminUser, input: ArticleInput): Promise<{ id: number; slug: string }> {
  const { db, now } = app;
  const slug = await freeSlug(app, "articles", input.slug || slugify(input.titleEn || input.titleBn), input.id);
  const existing = input.id ? await db.first<ArticleRow>("SELECT * FROM articles WHERE id = ?", input.id) : null;
  const words = { title_bn: input.titleBn, title_en: input.titleEn, excerpt_bn: input.excerptBn, excerpt_en: input.excerptEn, body_bn: input.bodyBn, body_en: input.bodyEn };
  const values: Record<string, SqlValue> = {
    kind: input.kind, slug, ...words, search_text: articleSearchText(words),
    topic_id: input.topicId, media_id: input.mediaId, status: input.status, review_status: input.reviewStatus, sources: input.sources, seo_title: input.seoTitle, seo_description: input.seoDescription,
    updated_at: now, published_at: existing?.published_at ?? (input.status === "published" ? now : null),
  };
  const ref = "(SELECT id FROM articles WHERE slug = ?)";
  await db.batch([
    existing ? db.updateStmt("articles", { id: existing.id }, values) : db.insertStmt("articles", { ...values, created_at: now }),
    db.stmt(`DELETE FROM article_products WHERE article_id = ${ref}`, slug),
    db.stmt(`DELETE FROM article_videos WHERE article_id = ${ref}`, slug),
    ...input.productIds.map((id) => db.stmt(`INSERT OR IGNORE INTO article_products (article_id, product_id) VALUES (${ref}, ?)`, slug, id)),
    ...input.videoIds.map((id) => db.stmt(`INSERT OR IGNORE INTO article_videos (article_id, video_id) VALUES (${ref}, ?)`, slug, id)),
  ]);
  const saved = await db.first<{ id: number }>("SELECT id FROM articles WHERE slug = ?", slug);
  await audit(app, actor, { action: existing ? "article.updated" : "article.created", entityType: "article", entityId: saved!.id, summary: `${input.titleBn} (${input.status})` });
  return { id: saved!.id, slug };
}

export async function getArticleForEdit(app: App, id: number) {
  const { db } = app;
  const article = await db.first<ArticleRow>("SELECT * FROM articles WHERE id = ?", id);
  if (!article) return null;
  const [images, products, videos] = await db.readAll<[Array<{ image: string }>, Array<{ id: number }>, Array<{ id: number }>]>([
    db.stmt(`SELECT ${mediaJson("m")} AS image FROM media m WHERE m.id = ?`, article.media_id),
    db.stmt("SELECT product_id AS id FROM article_products WHERE article_id = ?", id),
    db.stmt("SELECT video_id AS id FROM article_videos WHERE article_id = ?", id),
  ]);
  return { article, image: parseMedia(images[0]?.image), productIds: products.map((row) => row.id), videoIds: videos.map((row) => row.id) };
}

export interface AdminArticleRow {
  id: number;
  kind: ArticleKind;
  slug: string;
  title_bn: string;
  topic: string;
  status: ArticleRow["status"];
  review_status: ReviewStatus;
  updated_at: number;
}

export function listAdminArticles(app: App, options: { kind: string; status: string; query: string }): Promise<AdminArticleRow[]> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (options.kind === "guide" || options.kind === "blog") {
    where.push("a.kind = ?");
    params.push(options.kind);
  }
  if (["draft", "published", "archived"].includes(options.status)) {
    where.push("a.status = ?");
    params.push(options.status);
  }
  addSearch(where, params, "a.search_text", options.query);
  return app.db.all(
    `SELECT a.id, a.kind, a.slug, a.title_bn, COALESCE(t.name_bn, '') AS topic, a.status, a.review_status, a.updated_at
     FROM articles a LEFT JOIN topics t ON t.id = a.topic_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY a.updated_at DESC, a.id DESC LIMIT 200`,
    ...params,
  );
}

export async function deleteArticle(app: App, actor: AdminUser, id: number): Promise<void> {
  await app.db.batch([app.db.stmt("DELETE FROM articles WHERE id = ?", id), auditStatement(app, actor, { action: "article.deleted", entityType: "article", entityId: id })]);
}

// ---------------------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------------------

export interface VideoCard {
  id: number;
  youtube_id: string;
  title_bn: string;
  title_en: string;
  description_bn: string;
  topic_bn: string;
  topic_en: string;
  topic_slug: string;
  is_featured: number;
  published_at: number;
}
type VideoRow = VideoCard;

const VIDEO_COLUMNS = `v.id, v.youtube_id, v.title_bn, v.title_en, v.description_bn, COALESCE(t.name_bn, '') AS topic_bn, COALESCE(t.name_en, '') AS topic_en, COALESCE(t.slug, '') AS topic_slug, v.is_featured, v.published_at`;
const VIDEO_FROM = "FROM videos v LEFT JOIN topics t ON t.id = v.topic_id";

export async function listVideos(app: App, options: { topic?: string; query?: string; featuredFirst?: boolean; page?: number; pageSize?: number }): Promise<{ videos: VideoCard[]; total: number }> {
  const { page = 1, pageSize = 12 } = options;
  const where = ["v.is_visible = 1"];
  const params: SqlValue[] = [];
  if (options.topic) {
    where.push("t.slug = ?");
    params.push(options.topic);
  }
  addSearch(where, params, "v.search_text", options.query ?? "");
  const filter = `${VIDEO_FROM} WHERE ${where.join(" AND ")}`;
  const [videos, totals] = await app.db.readAll<[VideoCard[], Array<{ n: number }>]>([
    app.db.stmt(`SELECT ${VIDEO_COLUMNS} ${filter} ORDER BY ${options.featuredFirst ? "v.is_featured DESC, " : ""}v.published_at DESC, v.id DESC LIMIT ? OFFSET ?`, ...params, pageSize, (page - 1) * pageSize),
    app.db.stmt(`SELECT COUNT(*) AS n ${filter}`, ...params),
  ]);
  return { videos, total: totals[0]?.n ?? 0 };
}

export async function getVideo(app: App, youtubeId: string): Promise<{ video: VideoCard; products: ProductCard[]; articles: ArticleCard[]; more: VideoCard[] } | null> {
  const { db } = app;
  const video = await db.first<VideoCard>(`SELECT ${VIDEO_COLUMNS} ${VIDEO_FROM} WHERE v.youtube_id = ? AND v.is_visible = 1`, youtubeId);
  if (!video) return null;
  const [products, articles, more] = await db.readAll<[Array<{ id: number }>, Array<Omit<ArticleCard, "image"> & { image: string | null }>, VideoCard[]]>([
    db.stmt("SELECT product_id AS id FROM product_videos WHERE video_id = ?", video.id),
    db.stmt(`SELECT ${ARTICLE_COLUMNS} ${ARTICLE_FROM} JOIN article_videos x ON x.article_id = a.id WHERE x.video_id = ? AND a.status = 'published' LIMIT 4`, video.id),
    db.stmt(`SELECT ${VIDEO_COLUMNS} ${VIDEO_FROM} WHERE v.is_visible = 1 AND v.id <> ? ORDER BY (t.slug IS ?) DESC, v.published_at DESC LIMIT 4`, video.id, video.topic_slug || null),
  ]);
  return { video, articles: articles.map(toArticle), more, products: await productsByIds(app, products.map((row) => row.id)) };
}

export const videosForProduct = (app: App, productId: number) =>
  app.db.all<VideoCard>(`SELECT ${VIDEO_COLUMNS} ${VIDEO_FROM} JOIN product_videos x ON x.video_id = v.id WHERE x.product_id = ? AND v.is_visible = 1 ORDER BY v.published_at DESC LIMIT 4`, productId);

export interface AdminVideoRow extends VideoCard {
  topic_id: number | null;
  is_visible: number;
  source: "manual" | "api";
  product_ids: string;
}

export function listAdminVideos(app: App, query: string, page: number, pageSize: number): Promise<{ rows: AdminVideoRow[]; total: number }> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  addSearch(where, params, "v.search_text", query);
  const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return app.db
    .readAll<[AdminVideoRow[], Array<{ n: number }>]>([
      app.db.stmt(
        `SELECT ${VIDEO_COLUMNS}, v.topic_id, v.is_visible, v.source, (SELECT json_group_array(x.product_id) FROM product_videos x WHERE x.video_id = v.id) AS product_ids
         ${VIDEO_FROM} ${filter} ORDER BY v.published_at DESC, v.id DESC LIMIT ? OFFSET ?`,
        ...params, pageSize, (page - 1) * pageSize,
      ),
      app.db.stmt(`SELECT COUNT(*) AS n FROM videos v ${filter}`, ...params),
    ])
    .then(([rows, totals]) => ({ rows, total: totals[0]?.n ?? 0 }));
}

export interface VideoInput {
  id: number | null;
  youtubeId: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  topicId: number | null;
  isFeatured: boolean;
  isVisible: boolean;
  publishedAt: number | null;
  productIds: number[];
}

export async function saveVideo(app: App, actor: AdminUser, input: VideoInput): Promise<boolean> {
  const { db, now } = app;
  const values = {
    youtube_id: input.youtubeId, title_bn: input.titleBn, title_en: input.titleEn, description_bn: input.descriptionBn, topic_id: input.topicId,
    is_featured: input.isFeatured, is_visible: input.isVisible, published_at: input.publishedAt ?? now,
  };
  const searchText = videoSearchText(values);
  const ref = "(SELECT id FROM videos WHERE youtube_id = ?)";
  try {
    await db.batch([
      input.id ? db.updateStmt("videos", { id: input.id }, { ...values, search_text: searchText }) : db.insertStmt("videos", { ...values, search_text: searchText, created_at: now }),
      db.stmt(`DELETE FROM product_videos WHERE video_id = ${ref}`, input.youtubeId),
      ...input.productIds.map((id) => db.stmt(`INSERT OR IGNORE INTO product_videos (product_id, video_id) VALUES (?, ${ref})`, id, input.youtubeId)),
      auditStatement(app, actor, { action: "video.saved", entityType: "video", entityId: input.youtubeId, summary: input.titleBn }),
    ]);
    return true;
  } catch (error) {
    if (constraintFailed(error, "videos.youtube_id")) return false;
    throw error;
  }
}

export async function deleteVideo(app: App, actor: AdminUser, id: number): Promise<void> {
  await app.db.batch([app.db.stmt("DELETE FROM videos WHERE id = ?", id), auditStatement(app, actor, { action: "video.deleted", entityType: "video", entityId: id })]);
}

// ---------------------------------------------------------------------------------
// FAQ, pages, banners, announcements, homepage sections, message templates
// ---------------------------------------------------------------------------------

export interface FaqRow {
  id: number;
  question_bn: string;
  question_en: string;
  answer_bn: string;
  answer_en: string;
  show_on_home: number;
  is_visible: number;
  sort_order: number;
}

export const listFaqs = (db: Db, options: { all?: boolean; home?: boolean } = {}) =>
  db.all<FaqRow>(`SELECT * FROM faqs ${options.all ? "" : `WHERE is_visible = 1 ${options.home ? "AND show_on_home = 1" : ""}`} ORDER BY sort_order, id`);

export interface PageRow {
  slug: string;
  title_bn: string;
  title_en: string;
  body_bn: string;
  body_en: string;
  is_published: number;
  owner_note: string;
  sort_order: number;
  updated_at: number;
}

export const listPages = (db: Db) => db.all<PageRow>("SELECT * FROM pages ORDER BY sort_order, slug");
export const getPage = (db: Db, slug: string, options: { includeHidden?: boolean } = {}) =>
  db.first<PageRow>(`SELECT * FROM pages WHERE slug = ? ${options.includeHidden ? "" : "AND is_published = 1"}`, slug);

export interface BannerRow {
  id: number;
  title_bn: string;
  title_en: string;
  text_bn: string;
  text_en: string;
  button_bn: string;
  button_en: string;
  href: string;
  media_id: string | null;
  image: MediaRef | null;
  tone: "millet" | "leaf" | "coral" | "sky";
  starts_at: number | null;
  ends_at: number | null;
  is_active: number;
  sort_order: number;
}

export async function listBanners(app: App, options: { all?: boolean } = {}): Promise<BannerRow[]> {
  const live = "WHERE b.is_active = 1 AND (b.starts_at IS NULL OR b.starts_at <= ?1) AND (b.ends_at IS NULL OR b.ends_at > ?1)";
  const sql = `SELECT b.*, ${mediaJson("m")} AS image FROM banners b LEFT JOIN media m ON m.id = b.media_id ${options.all ? "" : live} ORDER BY b.sort_order, b.id DESC`;
  const rows = await app.db.all<Omit<BannerRow, "image"> & { image: string | null }>(sql, ...(options.all ? [] : [app.now]));
  return rows.map(toArticle);
}

export interface AnnouncementRow {
  id: number;
  message_bn: string;
  message_en: string;
  href: string;
  starts_at: number | null;
  ends_at: number | null;
  is_active: number;
  sort_order: number;
}

export const listAnnouncements = (db: Db) => db.all<AnnouncementRow>("SELECT * FROM announcements ORDER BY sort_order, id DESC");

export const HOME_SECTIONS = ["hero", "banners", "featured", "best_sellers", "new_arrivals", "offers", "categories", "videos", "guides", "why_us", "reviews", "faq"] as const;
export type HomeSectionType = (typeof HOME_SECTIONS)[number];

export interface HomeSectionRow {
  type: HomeSectionType;
  title_bn: string;
  title_en: string;
  text_bn: string;
  text_en: string;
  is_visible: number;
  item_limit: number;
  sort_order: number;
}

export const listHomeSections = (db: Db, options: { all?: boolean } = {}) =>
  db.all<HomeSectionRow>(`SELECT * FROM home_sections ${options.all ? "" : "WHERE is_visible = 1"} ORDER BY sort_order`);

export interface MessageTemplate {
  code: string;
  name: string;
  body: string;
  sort_order: number;
}
export const listTemplates = (db: Db) => db.all<MessageTemplate>("SELECT * FROM message_templates ORDER BY sort_order, code");

/** Simple content tables: one row in, one row out, always with an audit entry. */
type SimpleTable = "faqs" | "pages" | "banners" | "announcements" | "home_sections" | "message_templates";
const SIMPLE_KEY: Record<SimpleTable, string> = { faqs: "id", pages: "slug", banners: "id", announcements: "id", home_sections: "type", message_templates: "code" };

export async function saveSimple(app: App, actor: AdminUser, table: SimpleTable, id: string | number | null, values: Record<string, SqlValue>): Promise<void> {
  const key = SIMPLE_KEY[table];
  if (id !== null) await app.db.updateStmt(table, { [key]: id }, values).run();
  else {
    const last = await app.db.first<{ n: number }>(`SELECT COALESCE(MAX(sort_order), 0) + 10 AS n FROM ${table}`);
    await app.db.insertStmt(table, { sort_order: last?.n ?? 10, ...values }).run();
  }
  await audit(app, actor, { action: `${table}.saved`, entityType: table, entityId: id ?? "" });
}

export async function deleteSimple(app: App, actor: AdminUser, table: "faqs" | "pages" | "banners" | "announcements" | "message_templates", id: string | number): Promise<void> {
  await app.db.batch([
    app.db.stmt(`DELETE FROM ${table} WHERE ${SIMPLE_KEY[table]} = ?`, id),
    auditStatement(app, actor, { action: `${table}.deleted`, entityType: table, entityId: id }),
  ]);
}
