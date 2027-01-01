import type { D1PreparedStatement } from "@cloudflare/workers-types";
import type { DeliveryZone } from "~/core/delivery";
import type { MediaRef } from "~/core/media";
import { parseSettings, SETTINGS, type Settings, type SettingsGroup } from "~/core/settings";
import type { AdminUser, App } from "../context.server";
import type { Db } from "../db.server";
import { mediaJson, parseMedia } from "../media-ref.server";
import { auditStatement } from "./audit.server";

export async function getSettings(db: Db): Promise<Settings> {
  return parseSettings(await db.all<{ key: string; value: string }>("SELECT key, value FROM settings"));
}

export async function saveSettings<G extends SettingsGroup>(app: App, actor: AdminUser | null, group: G, value: Partial<Settings[G]>): Promise<void> {
  const current = (await getSettings(app.db))[group];
  const next = SETTINGS[group].parse({ ...current, ...value });
  await app.db.batch([
    app.db.stmt("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at", group, JSON.stringify(next), app.now),
    auditStatement(app, actor, { action: "settings.saved", entityType: "settings", entityId: group }),
  ]);
}

/** The hourly job has no visitor address to read, so it uses the one the owner last signed in with. */
export const rememberOrigin = (app: App) =>
  app.db.run("INSERT INTO meta (key, value) VALUES ('site_origin', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", app.origin);

// --- Content version ------------------------------------------------------------

/**
 * Public pages are cached at the edge under this number. Raising it makes every cached page stale at
 * once, which is why an owner's change shows on the website immediately.
 */
export const bumpContent = (db: Db): D1PreparedStatement =>
  db.stmt("INSERT INTO meta (key, value) VALUES ('content_version', '1') ON CONFLICT (key) DO UPDATE SET value = CAST(value AS INTEGER) + 1");

export async function contentVersion(db: Db): Promise<string> {
  return (await db.first<{ value: string }>("SELECT value FROM meta WHERE key = 'content_version'"))?.value ?? "0";
}

// --- Data every storefront page needs ---------------------------------------------

export interface NavItem {
  slug: string;
  name_bn: string;
  name_en: string;
}

export interface Announcement {
  id: number;
  message_bn: string;
  message_en: string;
  href: string;
}

/** What every public page may know. Notification, YouTube and maintenance settings stay on the server. */
export interface SiteData {
  settings: Pick<Settings, "store" | "contact" | "social" | "seo" | "language">;
  logo: MediaRef | null;
  shareImage: MediaRef | null;
  categories: NavItem[];
  pages: NavItem[];
  announcement: Announcement | null;
}

export async function loadSite(app: App): Promise<{ site: SiteData; maintenance: Settings["maintenance"] }> {
  const { db, now } = app;
  const [rows, categories, pages, announcements] = await db.readAll<[Array<{ key: string; value: string }>, NavItem[], NavItem[], Announcement[]]>([
    db.stmt("SELECT key, value FROM settings"),
    db.stmt("SELECT slug, name_bn, name_en FROM categories WHERE is_visible = 1 ORDER BY sort_order, id"),
    db.stmt("SELECT slug, title_bn AS name_bn, title_en AS name_en FROM pages WHERE is_published = 1 ORDER BY sort_order, slug"),
    db.stmt(
      `SELECT id, message_bn, message_en, href FROM announcements
       WHERE is_active = 1 AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) ORDER BY sort_order, id DESC LIMIT 1`,
      now, now,
    ),
  ]);
  const { store, contact, social, seo, language, maintenance } = parseSettings(rows);
  const wanted = [store.logoId, seo.imageId];
  const images = wanted.some(Boolean)
    ? await db.all<{ id: string; media: string }>(`SELECT m.id, ${mediaJson("m")} AS media FROM media m WHERE m.id IN (?, ?)`, wanted[0] ?? "", wanted[1] ?? "")
    : [];
  const byId = new Map(images.map((row) => [row.id, parseMedia(row.media)]));
  return {
    maintenance,
    site: {
      settings: { store, contact, social, seo, language }, categories, pages,
      announcement: announcements[0] ?? null,
      logo: byId.get(wanted[0] ?? "") ?? null,
      shareImage: byId.get(wanted[1] ?? "") ?? null,
    },
  };
}

// --- Delivery and payment configuration ---------------------------------------------

interface ZoneRow {
  id: number;
  name_bn: string;
  name_en: string;
  fee: number | null;
  free_over: number | null;
  note_bn: string;
  note_en: string;
  is_default: number;
  is_active: number;
  districts: string;
}

export async function listZones(db: Db, options: { includeInactive?: boolean } = {}): Promise<Array<DeliveryZone & { isActive: boolean }>> {
  const rows = await db.all<ZoneRow>(
    `SELECT z.*, (SELECT json_group_array(d.district) FROM delivery_zone_districts d WHERE d.zone_id = z.id) AS districts
     FROM delivery_zones z ${options.includeInactive ? "" : "WHERE z.is_active = 1"} ORDER BY z.sort_order, z.id`,
  );
  return rows.map((row) => ({
    id: row.id, nameBn: row.name_bn, nameEn: row.name_en, fee: row.fee, freeOver: row.free_over, noteBn: row.note_bn, noteEn: row.note_en,
    isDefault: row.is_default === 1, isActive: row.is_active === 1, districts: JSON.parse(row.districts) as string[],
  }));
}

export interface ZoneInput {
  id: number | null;
  nameBn: string;
  nameEn: string;
  fee: number | null;
  freeOver: number | null;
  noteBn: string;
  noteEn: string;
  isDefault: boolean;
  isActive: boolean;
  districts: string[];
}

export async function saveZone(app: App, actor: AdminUser, input: ZoneInput): Promise<void> {
  const { db } = app;
  const id = input.id ?? (await db.run("INSERT INTO delivery_zones (name_bn, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM delivery_zones))", input.nameBn)).lastId;
  const statements: D1PreparedStatement[] = [];
  if (input.isDefault) statements.push(db.stmt("UPDATE delivery_zones SET is_default = 0 WHERE id <> ?", id));
  statements.push(
    db.stmt(
      "UPDATE delivery_zones SET name_bn = ?, name_en = ?, fee = ?, free_over = ?, note_bn = ?, note_en = ?, is_default = ?, is_active = ? WHERE id = ?",
      input.nameBn, input.nameEn, input.fee, input.freeOver, input.noteBn, input.noteEn, input.isDefault, input.isActive, id,
    ),
    db.stmt("DELETE FROM delivery_zone_districts WHERE zone_id = ?", id),
    ...input.districts.map((district) => db.stmt("INSERT INTO delivery_zone_districts (district, zone_id) VALUES (?, ?) ON CONFLICT (district) DO UPDATE SET zone_id = excluded.zone_id", district, id)),
    auditStatement(app, actor, { action: "delivery.saved", entityType: "delivery_zone", entityId: id, summary: `${input.nameBn}: ${input.fee === null ? "চার্জ ঠিক হয়নি" : `৳${input.fee}`}` }),
  );
  await db.batch(statements);
}

export async function deleteZone(app: App, actor: AdminUser, id: number): Promise<void> {
  await app.db.batch([
    app.db.stmt("DELETE FROM delivery_zones WHERE id = ?", id),
    auditStatement(app, actor, { action: "delivery.deleted", entityType: "delivery_zone", entityId: id }),
  ]);
}

export interface PaymentMethod {
  code: string;
  kind: "cod" | "manual" | "gateway";
  name_bn: string;
  name_en: string;
  account_number: string;
  account_type: string;
  instructions_bn: string;
  instructions_en: string;
  requires_reference: number;
  is_enabled: number;
  sort_order: number;
}

export const listPaymentMethods = (db: Db, options: { includeDisabled?: boolean } = {}) =>
  db.all<PaymentMethod>(`SELECT * FROM payment_methods ${options.includeDisabled ? "" : "WHERE is_enabled = 1"} ORDER BY sort_order, code`);

export async function savePaymentMethod(app: App, actor: AdminUser, input: Omit<PaymentMethod, "kind" | "sort_order" | "requires_reference" | "is_enabled"> & { requires_reference: boolean; is_enabled: boolean }): Promise<void> {
  await app.db.batch([
    app.db.stmt(
      `UPDATE payment_methods SET name_bn = ?, name_en = ?, account_number = ?, account_type = ?, instructions_bn = ?, instructions_en = ?, requires_reference = ?, is_enabled = ? WHERE code = ?`,
      input.name_bn, input.name_en, input.account_number, input.account_type, input.instructions_bn, input.instructions_en, input.requires_reference, input.is_enabled, input.code,
    ),
    auditStatement(app, actor, { action: "payment_method.saved", entityType: "payment_method", entityId: input.code, summary: `${input.name_bn}: ${input.is_enabled ? "চালু" : "বন্ধ"} ${input.account_number}` }),
  ]);
}
