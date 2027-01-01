import { Send } from "lucide-react";
import { ActionForm, PageHead, Panel, Tag } from "~/components/admin/parts";
import { SettingsTabs } from "~/components/admin/tabs";
import { Button, Check, Notice } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { done, failed, unknownAction } from "~/server/outcome.server";
import { sendTest, telegramStatus } from "~/server/services/notifications.server";
import { getSettings, saveSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/settings-notifications";

export const middleware = [requireArea("settings")];

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  const [settings, telegram] = await Promise.all([getSettings(app.db), telegramStatus(app)]);
  return { values: settings.notifications, telegram };
}

const FLAGS = ["telegramEnabled", "includeCustomerDetails", "newOrder", "paymentSubmitted", "statusChange", "lowStock", "newReview", "dailySummary"] as const;

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const form = await request.formData();
  if (form.get("intent") === "test") {
    const problem = await sendTest(app);
    return problem === null ? done("পরীক্ষামূলক মেসেজ পাঠানো হয়েছে। Telegram দেখুন।") : failed(problem === "off" ? "আগে Telegram চালু করে সেভ করুন।" : `মেসেজ যায়নি (${problem})। টোকেন ও চ্যাট ID মিলিয়ে দেখুন।`);
  }
  if (form.get("intent") !== "save") return unknownAction();
  await saveSettings(app, getAdmin(context), "notifications", Object.fromEntries(FLAGS.map((flag) => [flag, form.get(flag) === "on"])));
  return done("নোটিফিকেশনের সেটিংস সেভ হয়েছে।");
}

export default function NotificationSettings({ loaderData: { values, telegram } }: Route.ComponentProps) {
  const ready = telegram.hasToken && telegram.hasChat;
  return (
    <>
      <PageHead title="সেটিংস" />
      <SettingsTabs />
      <Panel title="কোন খবর Telegram-এ যাবে" text="সব খবর উপরের ঘণ্টায় সব সময়ই জমা হয়। Telegram চালু করলে ফোনেও সঙ্গে সঙ্গে যাবে।" actions={telegram.enabled && ready ? <Tag tone="good">চালু</Tag> : <Tag>বন্ধ</Tag>}>
        {!ready && <Notice tone="info" className="mb-4" title="Telegram এখনো যুক্ত হয়নি">Cloudflare-এ <code>TELEGRAM_BOT_TOKEN</code> আর <code>TELEGRAM_CHAT_ID</code> নামে দুটি Secret দিতে হবে। ধাপগুলো Cloudflare ম্যানুয়ালে আছে। এগুলো ছাড়াও দোকান পুরো চলবে।</Notice>}
        <ActionForm intent="save">
          {({ busy }) => (
            <>
              <Check name="telegramEnabled" label="Telegram চালু" defaultChecked={values.telegramEnabled} />
              <div className="mt-2 grid gap-x-8 border-t border-line pt-3 sm:grid-cols-2">
                <Check name="newOrder" label="নতুন অর্ডার" defaultChecked={values.newOrder} />
                <Check name="paymentSubmitted" label="কাস্টমার Transaction ID দিলে" defaultChecked={values.paymentSubmitted} />
                <Check name="lowStock" label="স্টক কমলে বা শেষ হলে" defaultChecked={values.lowStock} />
                <Check name="newReview" label="নতুন মতামত" defaultChecked={values.newReview} />
                <Check name="statusChange" label="অর্ডারের ধাপ বদলালে" hint="টিমে একাধিক জন থাকলে কাজে লাগে" defaultChecked={values.statusChange} />
                <Check name="dailySummary" label="রাত ৯টায় দিনের হিসাব" defaultChecked={values.dailySummary} />
              </div>
              <Check name="includeCustomerDetails" label="মেসেজে কাস্টমারের নাম ও পুরো ফোন নম্বর দিন" hint="বন্ধ রাখাই নিরাপদ। তখন শুধু নম্বরের শেষ অংশ দেখাবে।" defaultChecked={values.includeCustomerDetails} className="mt-2 border-t border-line pt-3" />
              <Button className="mt-4" disabled={busy}>সেভ করুন</Button>
            </>
          )}
        </ActionForm>
      </Panel>
      {ready && (
        <Panel title="পরীক্ষা করে দেখুন" className="mt-5">
          <ActionForm intent="test">{({ busy }) => <Button variant="outline" disabled={busy}><Send size={17} aria-hidden />{busy ? "পাঠানো হচ্ছে…" : "একটি মেসেজ পাঠান"}</Button>}</ActionForm>
          <p className="mt-3 text-ink-soft">{telegram.lastError ? `শেষ চেষ্টা সফল হয়নি: ${telegram.lastError}` : telegram.lastSentAt ? `শেষ মেসেজ গেছে ${formatDateTime(telegram.lastSentAt)}` : "এখনো কোনো মেসেজ যায়নি।"}</p>
        </Panel>
      )}
    </>
  );
}
