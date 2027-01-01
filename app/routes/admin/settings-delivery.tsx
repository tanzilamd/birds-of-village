import { Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { ActionForm, ConfirmButton, EditRow, PageHead, Panel, Tag } from "~/components/admin/parts";
import { SettingsTabs } from "~/components/admin/tabs";
import { Button, Check, cx, Notice, TextField } from "~/components/ui";
import type { DeliveryZone } from "~/core/delivery";
import { formatNumber, formatTaka } from "~/core/digits";
import { DISTRICT_CODES, DIVISIONS, isDistrict } from "~/core/districts";
import { checkbox, line, optionalId, optionalLine, optionalNumber, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { deleteZone, listZones, saveZone } from "~/server/services/settings.server";
import type { Route } from "./+types/settings-delivery";

export const middleware = [requireArea("settings")];

export async function loader({ context }: Route.LoaderArgs) {
  const zones = await listZones(getApp(context).db, { includeInactive: true });
  const covered = zones.some((zone) => zone.isDefault && zone.isActive) || DISTRICT_CODES.every((code) => zones.some((zone) => zone.isActive && zone.districts.includes(code)));
  return { zones, covered };
}

const schema = z.object({
  id: optionalId, nameBn: line("এলাকার নাম", { min: 2, max: 60 }), nameEn: optionalLine("ইংরেজি নাম", 60), fee: optionalNumber("ডেলিভারি চার্জ", { max: 100_000 }), freeOver: optionalNumber("ফ্রি ডেলিভারির সীমা", { min: 1, max: 10_000_000 }), noteBn: optionalLine("নোট", 200), noteEn: optionalLine("নোট", 200),
  isDefault: checkbox, isActive: checkbox, districts: z.preprocess((value) => value ?? [], z.array(z.string().refine(isDistrict)).max(64)),
});

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  if (form.get("intent") === "delete") {
    await deleteZone(app, actor, Number(form.get("id")) || 0);
    return done("এলাকাটি মুছে ফেলা হয়েছে।");
  }
  if (form.get("intent") !== "save") return unknownAction();
  const parsed = parseForm(schema, form);
  if (!parsed.ok) return checkFields(parsed.errors);
  await saveZone(app, actor, parsed.data);
  return done(`${parsed.data.nameBn}: ${parsed.data.fee === null ? "চার্জ এখনো দেওয়া হয়নি" : `চার্জ ${formatTaka(parsed.data.fee)}`}।`);
}

type Zone = DeliveryZone & { isActive: boolean };

function ZoneForm({ zone, onDone }: { zone?: Zone; onDone?: () => void }) {
  const id = zone?.id ?? "new";
  const [isDefault, setDefault] = useState(zone?.isDefault ?? false);
  return (
    <ActionForm intent="save" fields={{ id: zone?.id }} clears={!zone} onDone={onDone}>
      {({ errors, busy }) => (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="এলাকার নাম" name="nameBn" id={`z-name-${id}`} defaultValue={zone?.nameBn} error={errors.nameBn} />
            <TextField label="ইংরেজি নাম" name="nameEn" id={`z-name-en-${id}`} defaultValue={zone?.nameEn} error={errors.nameEn} />
            <TextField label="ডেলিভারি চার্জ (৳)" name="fee" id={`z-fee-${id}`} inputMode="numeric" defaultValue={zone?.fee ?? ""} error={errors.fee} hint="ফাঁকা থাকলে এই এলাকার অর্ডার নেওয়া যাবে না। ফ্রি হলে ০ লিখুন।" />
            <TextField label="কত টাকার বেশি হলে ফ্রি (৳)" name="freeOver" id={`z-free-${id}`} inputMode="numeric" defaultValue={zone?.freeOver ?? ""} error={errors.freeOver} hint="না চাইলে ফাঁকা রাখুন" />
            <TextField label="কাস্টমারের জন্য নোট" name="noteBn" id={`z-note-${id}`} defaultValue={zone?.noteBn} error={errors.noteBn} placeholder="যেমন: ২ থেকে ৪ দিন লাগে" hint="নিশ্চিত না হলে সময়ের কথা লিখবেন না" />
            <TextField label="নোট, ইংরেজিতে" name="noteEn" id={`z-note-en-${id}`} defaultValue={zone?.noteEn} error={errors.noteEn} />
          </div>
          <Check name="isDefault" label="বাকি সব জেলার জন্য এই চার্জ" hint="যেসব জেলা অন্য কোনো এলাকায় নেই, সেগুলোতে এটি খাটবে। একটি এলাকাতেই এই টিক থাকে।" checked={isDefault} onChange={(event) => setDefault(event.target.checked)} className="mt-4" />
          <details className="mt-3 rounded-control border border-line p-3" open={!isDefault && !zone?.districts.length}>
            <summary className="flex min-h-9 items-center font-semibold">এই এলাকার জেলা{zone && zone.districts.length > 0 && ` (${formatNumber(zone.districts.length)}টি)`}</summary>
            <div className="mt-3 space-y-4">
              {DIVISIONS.map((division) => (
                <fieldset key={division.en}><legend className="mb-1.5 text-ink-soft">{division.bn}</legend>
                  <div className="flex flex-wrap gap-2">{division.districts.map(([code, bn]) => <label key={code} className="cursor-pointer rounded-full border border-line px-3 py-1 has-checked:border-leaf-700 has-checked:bg-leaf-100 has-checked:font-semibold has-focus-visible:outline-3 has-focus-visible:outline-millet-500"><input type="checkbox" name="districts[]" value={code} defaultChecked={zone?.districts.includes(code)} className="sr-only" />{bn}</label>)}</div>
                </fieldset>
              ))}
            </div>
          </details>
          <div className="mt-4 flex flex-wrap items-center gap-5"><Button disabled={busy}>সেভ করুন</Button><Check name="isActive" label="চালু" defaultChecked={zone?.isActive ?? true} /></div>
        </>
      )}
    </ActionForm>
  );
}

export default function DeliverySettings({ loaderData: { zones, covered } }: Route.ComponentProps) {
  const [adding, setAdding] = useState(false);
  const missing = zones.filter((zone) => zone.isActive && zone.fee === null);
  return (
    <>
      <PageHead title="সেটিংস" />
      <SettingsTabs />
      {missing.length > 0 && <Notice tone="bad" className="mb-5" title={`${missing.map((zone) => zone.nameBn).join(" ও ")}: চার্জ দেওয়া বাকি`}>চার্জ না দেওয়া পর্যন্ত ওই এলাকা থেকে কেউ অর্ডার করতে পারবেন না।</Notice>}
      {!covered && <Notice tone="warn" className="mb-5" title="কিছু জেলা কোনো এলাকায় নেই">একটি এলাকায় "বাকি সব জেলার জন্য" টিক দিলে সারা দেশ থেকে অর্ডার আসতে পারবে।</Notice>}
      <Panel title="ডেলিভারি এলাকা ও চার্জ" text="কাস্টমার জেলা বাছলে এখান থেকেই চার্জ বসে।" actions={<Button type="button" variant="outline" size="sm" onClick={() => setAdding(!adding)}><Plus size={17} aria-hidden />{adding ? "বন্ধ করুন" : "নতুন এলাকা"}</Button>}>
        {adding && <div className="mb-4 rounded-control bg-leaf-50 p-4"><ZoneForm onDone={() => setAdding(false)} /></div>}
        <div className="border-t border-line">
          {zones.map((zone) => (
            <EditRow
              key={zone.id} open={zone.fee === null} title={zone.nameBn} meta={zone.isDefault ? "বাকি সব জেলা" : `${formatNumber(zone.districts.length)}টি জেলা`}
              tags={<span className="flex flex-wrap items-center gap-2">{!zone.isActive && <Tag>বন্ধ</Tag>}{zone.freeOver !== null && <Tag tone="good">{formatTaka(zone.freeOver)} থেকে ফ্রি</Tag>}<strong className={cx("font-semibold", zone.fee === null && "text-danger")}>{zone.fee === null ? "চার্জ দিন" : zone.fee === 0 ? "ফ্রি" : formatTaka(zone.fee)}</strong></span>}
            >
              <ZoneForm zone={zone} />
              <ActionForm intent="delete" fields={{ id: zone.id }} className="mt-5 border-t border-line pt-3">{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" disabled={busy} ask={`"${zone.nameBn}" মুছে ফেলবেন? আগের অর্ডারে কোনো প্রভাব পড়বে না।`}>মুছে ফেলুন</ConfirmButton>}</ActionForm>
            </EditRow>
          ))}
        </div>
      </Panel>
    </>
  );
}
