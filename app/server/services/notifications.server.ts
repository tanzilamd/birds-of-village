import type { D1PreparedStatement } from "@cloudflare/workers-types";
import type { Settings } from "~/core/settings";
import type { App, Env } from "../context.server";
import { getSettings } from "./settings.server";

export type NotificationType = "new_order" | "payment_submitted" | "status_change" | "low_stock" | "out_of_stock" | "new_review" | "daily_summary" | "system" | "test";

export interface NotificationInput {
  type: NotificationType;
  title: string;
  body?: string;
  /** Path inside the admin area. */
  link?: string;
}

/** Every notification is stored first, so the bell in the dashboard works with no outside service at all. */
export const notificationStatement = (app: App, input: NotificationInput): D1PreparedStatement =>
  app.db.stmt("INSERT INTO notifications (type, title, body, link, created_at) VALUES (?, ?, ?, ?, ?)", input.type, input.title, input.body ?? "", input.link ?? "", app.now);

export async function notify(app: App, input: NotificationInput): Promise<void> {
  await notificationStatement(app, input).run();
  app.later(deliverPending(app));
}

/**
 * An outside channel. To add SMS, email or WhatsApp later, write one more object like this and add it
 * to CHANNELS. Nothing else in the project needs to change.
 */
interface Channel {
  id: string;
  isReady: (env: Env, settings: Settings) => boolean;
  send: (env: Env, message: { title: string; body: string; url: string }) => Promise<void>;
}

const telegram: Channel = {
  id: "telegram",
  isReady: (env, settings) => Boolean(settings.notifications.telegramEnabled && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
  async send(env, message) {
    const text = [message.title, message.body, message.url].filter(Boolean).join("\n").slice(0, 3900);
    const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Telegram HTTP ${response.status}`);
  },
};

const CHANNELS: Channel[] = [telegram];
const MAX_ATTEMPTS = 5;
/** Older notifications are never sent late. This also avoids a flood when a channel is first switched on. */
const FRESH_MS = 3 * 60 * 60 * 1000;

function wantedTypes(settings: Settings): NotificationType[] {
  const on = settings.notifications;
  const types: NotificationType[] = ["test", "system"];
  if (on.newOrder) types.push("new_order");
  if (on.paymentSubmitted) types.push("payment_submitted");
  if (on.statusChange) types.push("status_change");
  if (on.lowStock) types.push("low_stock", "out_of_stock");
  if (on.newReview) types.push("new_review");
  if (on.dailySummary) types.push("daily_summary");
  return types;
}

/** Error text is reduced to a safe summary. The request address contains the bot token, so it is never kept. */
const safeError = (error: unknown): string =>
  error instanceof Error ? (/^Telegram HTTP \d+$/.test(error.message) ? error.message : error.name === "TimeoutError" ? "Timed out" : "Could not connect") : "Unknown error";

/** Sends what is waiting. Safe to call at any time, from several requests at once. Never throws. */
export async function deliverPending(app: App): Promise<{ sent: number; failed: number }> {
  const totals = { sent: 0, failed: 0 };
  try {
    const settings = await getSettings(app.db);
    for (const channel of CHANNELS.filter((item) => item.isReady(app.env, settings))) {
      const types = wantedTypes(settings);
      await app.db.run(
        `INSERT OR IGNORE INTO notification_deliveries (notification_id, channel, updated_at)
         SELECT id, ?, ? FROM notifications WHERE created_at > ? AND type IN (${types.map(() => "?").join(", ")})`,
        channel.id, app.now, app.now - FRESH_MS, ...types,
      );
      const waiting = await app.db.all<{ id: number; title: string; body: string; link: string; attempts: number }>(
        `SELECT n.id, n.title, n.body, n.link, d.attempts FROM notification_deliveries d JOIN notifications n ON n.id = d.notification_id
         WHERE d.channel = ? AND d.status <> 'sent' AND d.attempts < ? AND n.created_at > ? ORDER BY n.id LIMIT 20`,
        channel.id, MAX_ATTEMPTS, app.now - FRESH_MS,
      );
      for (const item of waiting) {
        // Claiming the attempt first means two requests cannot send the same message twice.
        const claim = await app.db.run(
          "UPDATE notification_deliveries SET attempts = attempts + 1, updated_at = ? WHERE notification_id = ? AND channel = ? AND attempts = ? AND status <> 'sent'",
          app.now, item.id, channel.id, item.attempts,
        );
        if (!claim.changes) continue;
        try {
          await channel.send(app.env, { title: item.title, body: item.body, url: item.link ? `${app.origin}${item.link}` : "" });
          await app.db.run("UPDATE notification_deliveries SET status = 'sent', last_error = '' WHERE notification_id = ? AND channel = ?", item.id, channel.id);
          totals.sent += 1;
        } catch (error) {
          await app.db.run("UPDATE notification_deliveries SET status = 'failed', last_error = ? WHERE notification_id = ? AND channel = ?", safeError(error), item.id, channel.id);
          totals.failed += 1;
        }
      }
    }
  } catch (error) {
    console.error("Notification delivery stopped:", safeError(error));
  }
  return totals;
}

/** Sends one message now and says what went wrong, if anything. "off" means no outside channel is ready. */
export async function sendTest(app: App): Promise<string | null> {
  const settings = await getSettings(app.db);
  const ready = CHANNELS.filter((channel) => channel.isReady(app.env, settings));
  if (!ready.length) return "off";
  for (const channel of ready) {
    try {
      await channel.send(app.env, { title: "Birds of Village: পরীক্ষা", body: "এই মেসেজ পেলে নোটিফিকেশন ঠিকমতো কাজ করছে।", url: `${app.origin}/admin` });
    } catch (error) {
      return safeError(error);
    }
  }
  return null;
}

export interface NotificationRow {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  read_at: number | null;
  created_at: number;
}

export const listNotifications = (app: App, limit = 60) =>
  app.db.all<NotificationRow>("SELECT * FROM notifications ORDER BY id DESC LIMIT ?", limit);

export const markAllRead = (app: App) => app.db.run("UPDATE notifications SET read_at = ? WHERE read_at IS NULL", app.now);

export interface TelegramStatus {
  hasToken: boolean;
  hasChat: boolean;
  enabled: boolean;
  lastError: string | null;
  lastSentAt: number | null;
}

export async function telegramStatus(app: App): Promise<TelegramStatus> {
  const [settings, last, sent] = await Promise.all([
    getSettings(app.db),
    app.db.first<{ last_error: string; status: string }>("SELECT last_error, status FROM notification_deliveries WHERE channel = 'telegram' AND attempts > 0 ORDER BY updated_at DESC, notification_id DESC LIMIT 1"),
    app.db.first<{ at: number | null }>("SELECT MAX(updated_at) AS at FROM notification_deliveries WHERE channel = 'telegram' AND status = 'sent'"),
  ]);
  return {
    hasToken: Boolean(app.env.TELEGRAM_BOT_TOKEN), hasChat: Boolean(app.env.TELEGRAM_CHAT_ID), enabled: settings.notifications.telegramEnabled,
    lastError: last?.status === "failed" ? last.last_error : null, lastSentAt: sent?.at ?? null,
  };
}
