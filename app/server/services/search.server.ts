import { markdownText } from "~/core/markdown";
import { searchTerms, toSearchText } from "~/core/text";
import { chunk, type Db, type SqlValue } from "../db.server";

/**
 * Every product, article and video keeps a prepared `search_text`. A search looks for each typed word
 * in it, in any order. INSTR is used and not LIKE, because D1 refuses LIKE patterns over 50 bytes, and
 * that is only 16 Bengali letters.
 */
export function addSearch(where: string[], params: SqlValue[], column: string, query: string): string[] {
  const terms = searchTerms(query);
  for (const term of terms) {
    where.push(`INSTR(${column}, ?) > 0`);
    params.push(term);
  }
  return terms;
}

/** Names come first, so the position of a match also says whether it was found in the name. */
export async function reindexProducts(db: Db, where: string, ...params: SqlValue[]): Promise<void> {
  const rows = await db.all<{ id: number; words: string }>(
    `SELECT p.id, p.name_bn || ' ' || p.name_en || ' ' || p.summary_bn || ' ' || p.summary_en || ' ' || COALESCE(c.name_bn || ' ' || c.name_en, '') || ' ' ||
            COALESCE((SELECT GROUP_CONCAT(v.sku || ' ' || v.label_bn || ' ' || v.label_en, ' ') FROM product_variants v WHERE v.product_id = p.id AND v.is_active = 1), '') || ' ' ||
            CASE WHEN p.species_verified = 1 THEN COALESCE((SELECT GROUP_CONCAT(s.name_bn || ' ' || s.name_en, ' ') FROM product_species ps JOIN species s ON s.id = ps.species_id WHERE ps.product_id = p.id), '') ELSE '' END AS words
     FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${where}`,
    ...params,
  );
  await store(db, "products", rows.map((row) => ({ id: row.id, text: toSearchText(row.words) })));
}

interface ArticleWords {
  title_bn: string;
  title_en: string;
  excerpt_bn: string;
  excerpt_en: string;
  body_bn: string;
  body_en: string;
}

export const articleSearchText = (row: ArticleWords): string =>
  toSearchText(row.title_bn, row.title_en, row.excerpt_bn, row.excerpt_en, markdownText(row.body_bn), markdownText(row.body_en)).slice(0, 60_000);

export const videoSearchText = (row: { title_bn: string; title_en: string; youtube_id: string }): string => toSearchText(row.title_bn, row.title_en, row.youtube_id);

const store = async (db: Db, table: "products" | "articles" | "videos", rows: Array<{ id: number; text: string }>) => {
  for (const group of chunk(rows, 50)) await db.batch(group.map((row) => db.updateStmt(table, { id: row.id }, { search_text: row.text })));
};

/** Raise this after changing `toSearchText`. Everything is then prepared again on the next visit. */
const SEARCH_VERSION = "1";

export async function refreshSearchText(db: Db): Promise<void> {
  const stored = await db.first<{ value: string }>("SELECT value FROM meta WHERE key = 'search_version'");
  if (stored?.value === SEARCH_VERSION) return;
  await reindexProducts(db, "1 = 1");
  const articles = await db.all<ArticleWords & { id: number }>("SELECT id, title_bn, title_en, excerpt_bn, excerpt_en, body_bn, body_en FROM articles");
  await store(db, "articles", articles.map((row) => ({ id: row.id, text: articleSearchText(row) })));
  const videos = await db.all<{ id: number; title_bn: string; title_en: string; youtube_id: string }>("SELECT id, title_bn, title_en, youtube_id FROM videos");
  await store(db, "videos", videos.map((row) => ({ id: row.id, text: videoSearchText(row) })));
  await db.run("INSERT INTO meta (key, value) VALUES ('search_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", SEARCH_VERSION);
}
