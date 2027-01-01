import { z } from "zod";
import { ImageField } from "~/components/admin/image-field";
import { ActionForm, PageHead, Panel, SaveBar } from "~/components/admin/parts";
import { SettingsTabs } from "~/components/admin/tabs";
import { Check, TextArea, TextField } from "~/components/ui";
import type { MediaRef } from "~/core/media";
import { checkbox, line, mediaId, optionalLine, optionalPhone, optionalText, optionalUrl, parseForm, wholeNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { mediaJson, parseMedia } from "~/server/media-ref.server";
import { checkFields, done } from "~/server/outcome.server";
import { getSettings, saveSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/settings";

export const middleware = [requireArea("settings")];

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = getApp(context);
  const { store, contact, social, checkout } = await getSettings(db);
  const logo: MediaRef | null = store.logoId ? parseMedia((await db.first<{ image: string }>(`SELECT ${mediaJson("m")} AS image FROM media m WHERE m.id = ?`, store.logoId))?.image) : null;
  return { store, contact, social, checkout, logo };
}

const optionalEmail = z.preprocess((value) => (typeof value === "string" ? value.trim().toLowerCase() : ""), z.union([z.literal(""), z.email("সঠিক ইমেইল লিখুন")]));
const schema = z.object({
  name: line("দোকানের নাম", { min: 2, max: 60 }), taglineBn: optionalLine("স্লোগান", 120), taglineEn: optionalLine("স্লোগান", 120), logoId: mediaId,
  phone: optionalPhone, whatsapp: optionalPhone, email: optionalEmail, addressBn: optionalLine("ঠিকানা", 200), addressEn: optionalLine("ঠিকানা", 200), hoursBn: optionalLine("সময়", 120), hoursEn: optionalLine("সময়", 120),
  youtube: optionalUrl("লিংক"), facebook: optionalUrl("লিংক"), messenger: optionalUrl("লিংক"), instagram: optionalUrl("লিংক"), tiktok: optionalUrl("লিংক"),
  isOpen: checkbox, minOrder: wholeNumber("সর্বনিম্ন অর্ডার", { max: 1_000_000 }), maxQtyPerItem: wholeNumber("সর্বোচ্চ সংখ্যা", { min: 1, max: 99 }), noteBn: optionalText("নোট", 500), noteEn: optionalText("নোট", 500),
});

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  const { name, taglineBn, taglineEn, logoId, phone, whatsapp, email, addressBn, addressEn, hoursBn, hoursEn, youtube, facebook, messenger, instagram, tiktok, ...checkout } = parsed.data;
  await saveSettings(app, actor, "store", { name, taglineBn, taglineEn, logoId });
  await saveSettings(app, actor, "contact", { phone, whatsapp, email, addressBn, addressEn, hoursBn, hoursEn });
  await saveSettings(app, actor, "social", { youtube, facebook, messenger, instagram, tiktok });
  await saveSettings(app, actor, "checkout", checkout);
  return done("সেটিংস সেভ হয়েছে।");
}

export default function Settings({ loaderData: { store, contact, social, checkout, logo } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="সেটিংস" />
      <SettingsTabs />
      <ActionForm intent="save">
        {({ errors, busy }) => (
          <>
            <div className="space-y-5">
              <Panel title="দোকান">
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="দোকানের নাম" name="name" defaultValue={store.name} error={errors.name} />
                  <ImageField label="লোগো" name="logoId" initial={logo ? [logo] : []} alt={store.name} hint="চারকোনা বা গোল লোগো। না দিলে পাখির হাঁড়ির ছবি দেখাবে।" />
                  <TextField label="স্লোগান" name="taglineBn" defaultValue={store.taglineBn} error={errors.taglineBn} />
                  <TextField label="স্লোগান, ইংরেজিতে" name="taglineEn" defaultValue={store.taglineEn} error={errors.taglineEn} />
                </div>
              </Panel>
              <Panel title="যোগাযোগ" text="যেটি ফাঁকা রাখবেন, সেটি ওয়েবসাইটে দেখাবে না।">
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="ফোন নম্বর" name="phone" inputMode="tel" defaultValue={contact.phone} error={errors.phone} />
                  <TextField label="WhatsApp নম্বর" name="whatsapp" inputMode="tel" defaultValue={contact.whatsapp} error={errors.whatsapp} />
                  <TextField label="ইমেইল" name="email" type="email" defaultValue={contact.email} error={errors.email} />
                  <TextField label="কখন ফোন করা যাবে" name="hoursBn" defaultValue={contact.hoursBn} error={errors.hoursBn} placeholder="যেমন: প্রতিদিন সকাল ১০টা থেকে রাত ৮টা" />
                  <TextField label="ঠিকানা" name="addressBn" defaultValue={contact.addressBn} error={errors.addressBn} />
                  <TextField label="ঠিকানা, ইংরেজিতে" name="addressEn" defaultValue={contact.addressEn} error={errors.addressEn} />
                  <TextField label="ফোনের সময়, ইংরেজিতে" name="hoursEn" defaultValue={contact.hoursEn} error={errors.hoursEn} />
                </div>
              </Panel>
              <Panel title="সোশ্যাল মিডিয়া">
                <div className="grid gap-4 md:grid-cols-2">
                  {([["youtube", "YouTube"], ["facebook", "Facebook পেজ"], ["messenger", "Messenger"], ["instagram", "Instagram"], ["tiktok", "TikTok"]] as const).map(([key, label]) => <TextField key={key} label={label} name={key} type="url" inputMode="url" defaultValue={social[key]} error={errors[key]} placeholder="https://" />)}
                </div>
              </Panel>
              <Panel title="অর্ডার নেওয়া">
                <Check name="isOpen" label="ওয়েবসাইটে অর্ডার চালু" hint="ছুটিতে গেলে টিক তুলে দিন। দোকান দেখা যাবে, কিন্তু অর্ডার করা যাবে না।" defaultChecked={checkout.isOpen} className="mb-4" />
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="সর্বনিম্ন কত টাকার অর্ডার (৳)" name="minOrder" inputMode="numeric" defaultValue={checkout.minOrder} error={errors.minOrder} hint="কোনো সীমা না চাইলে ০" />
                  <TextField label="একটি পণ্য সর্বোচ্চ কয়টি" name="maxQtyPerItem" inputMode="numeric" defaultValue={checkout.maxQtyPerItem} error={errors.maxQtyPerItem} hint="এক অর্ডারে। ভুল করে বেশি অর্ডার ঠেকাতে।" />
                  <TextArea label="অর্ডারের পাতায় নোট" name="noteBn" rows={2} defaultValue={checkout.noteBn} error={errors.noteBn} placeholder="যেমন: শুক্রবার ডেলিভারি হয় না" />
                  <TextArea label="নোট, ইংরেজিতে" name="noteEn" rows={2} defaultValue={checkout.noteEn} error={errors.noteEn} />
                </div>
              </Panel>
            </div>
            <SaveBar busy={busy} />
          </>
        )}
      </ActionForm>
    </>
  );
}
