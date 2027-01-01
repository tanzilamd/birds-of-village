import { z } from "zod";
import { ImageField } from "~/components/admin/image-field";
import { ActionForm, PageHead, Panel, SaveBar } from "~/components/admin/parts";
import { SettingsTabs } from "~/components/admin/tabs";
import { Check, Notice, TextArea, TextField } from "~/components/ui";
import { checkbox, mediaId, optionalLine, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { mediaJson, parseMedia } from "~/server/media-ref.server";
import { checkFields, done } from "~/server/outcome.server";
import { getSettings, saveSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/settings-website";

export const middleware = [requireArea("settings")];

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = getApp(context);
  const { seo, language, maintenance, reviews } = await getSettings(db);
  const image = seo.imageId ? parseMedia((await db.first<{ image: string }>(`SELECT ${mediaJson("m")} AS image FROM media m WHERE m.id = ?`, seo.imageId))?.image) : null;
  return { seo, language, maintenance, reviews, image };
}

const schema = z.object({
  titleBn: optionalLine("শিরোনাম", 90), titleEn: optionalLine("শিরোনাম", 90), descriptionBn: optionalLine("বর্ণনা", 200), descriptionEn: optionalLine("বর্ণনা", 200), imageId: mediaId, englishEnabled: checkbox, reviewsEnabled: checkbox,
  maintenanceEnabled: checkbox, messageBn: optionalLine("বার্তা", 300), messageEn: optionalLine("বার্তা", 300),
});

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  const { englishEnabled, reviewsEnabled, maintenanceEnabled, messageBn, messageEn, ...seo } = parsed.data;
  await saveSettings(app, actor, "seo", seo);
  await saveSettings(app, actor, "language", { englishEnabled });
  await saveSettings(app, actor, "reviews", { enabled: reviewsEnabled });
  await saveSettings(app, actor, "maintenance", { enabled: maintenanceEnabled, messageBn, messageEn });
  return done(maintenanceEnabled ? "সেভ হয়েছে। দোকান এখন কাস্টমারের জন্য বন্ধ।" : "সেভ হয়েছে।");
}

export default function WebsiteSettings({ loaderData: { seo, language, maintenance, reviews, image } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="সেটিংস" />
      <SettingsTabs />
      {maintenance.enabled && <Notice tone="bad" className="mb-5" title="দোকান এখন বন্ধ">কাস্টমার শুধু বার্তাটি দেখছেন। আপনি সাইন ইন করা আছেন বলে দোকান দেখতে পাচ্ছেন।</Notice>}
      <ActionForm intent="save">
        {({ errors, busy }) => (
          <>
            <div className="space-y-5">
              <Panel title="Google ও Facebook-এ যেভাবে দেখাবে" text="হোমপেজের জন্য। পণ্য ও গাইডের নিজস্ব শিরোনাম তাদের পাতা থেকে আসে।">
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField label="শিরোনাম" name="titleBn" defaultValue={seo.titleBn} error={errors.titleBn} hint="৬০ অক্ষরের মধ্যে রাখলে পুরোটা দেখা যায়" />
                  <TextField label="শিরোনাম, ইংরেজিতে" name="titleEn" defaultValue={seo.titleEn} error={errors.titleEn} />
                  <TextArea label="বর্ণনা" name="descriptionBn" rows={3} defaultValue={seo.descriptionBn} error={errors.descriptionBn} hint="১৬০ অক্ষরের মধ্যে" />
                  <TextArea label="বর্ণনা, ইংরেজিতে" name="descriptionEn" rows={3} defaultValue={seo.descriptionEn} error={errors.descriptionEn} />
                  <ImageField label="শেয়ারের ছবি" name="imageId" initial={image ? [image] : []} hint="Facebook বা WhatsApp-এ লিংক দিলে এই ছবি দেখায়। ১২০০ × ৬৩০ মাপ ভালো।" />
                </div>
              </Panel>
              <Panel title="ভাষা ও মতামত">
                <Check name="englishEnabled" label="ইংরেজি পাতা চালু" hint="বন্ধ করলে শুধু বাংলা থাকবে, EN বোতামও দেখাবে না" defaultChecked={language.englishEnabled} />
                <Check name="reviewsEnabled" label="ক্রেতার মতামত চালু" hint="ডেলিভারি পাওয়া কাস্টমার মতামত লিখতে পারবেন" defaultChecked={reviews.enabled} />
              </Panel>
              <Panel title="সাময়িক বন্ধ" text="বড় কোনো পরিবর্তনের সময় পুরো দোকান বন্ধ রাখতে। শুধু অর্ডার বন্ধ করতে চাইলে প্রথম ট্যাবে যান।">
                <Check name="maintenanceEnabled" label="পুরো ওয়েবসাইট বন্ধ রাখুন" defaultChecked={maintenance.enabled} className="mb-3" />
                <div className="grid gap-4 md:grid-cols-2"><TextArea label="কাস্টমার যা দেখবেন" name="messageBn" rows={2} defaultValue={maintenance.messageBn} error={errors.messageBn} /><TextArea label="ইংরেজিতে" name="messageEn" rows={2} defaultValue={maintenance.messageEn} error={errors.messageEn} /></div>
              </Panel>
            </div>
            <SaveBar busy={busy} />
          </>
        )}
      </ActionForm>
    </>
  );
}
