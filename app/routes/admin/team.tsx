import { z } from "zod";
import { ActionForm, EditRow, PageHead, Panel, Tag } from "~/components/admin/parts";
import { Button, Check, SelectField, TextField } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { ROLE_HELP, ROLE_LABEL, ROLES } from "~/core/permissions";
import { checkbox, email, line, newPassword, parseForm, recordId } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, failed, unknownAction } from "~/server/outcome.server";
import { addTeamMember, listTeam, updateTeamMember } from "~/server/services/auth.server";
import type { Route } from "./+types/team";

export const middleware = [requireArea("team")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ rows: await listTeam(getApp(context)), me: getAdmin(context).id });

const role = z.enum(ROLES);
const addSchema = z.object({ name: line("নাম", { min: 2, max: 80 }), email, role, password: newPassword });
const updateSchema = z.object({ id: recordId("সদস্য"), role, isActive: checkbox, password: z.preprocess((value) => (value === "" ? undefined : value), newPassword.optional()) });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const form = await request.formData();
  if (form.get("intent") === "add") {
    const parsed = parseForm(addSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    return (await addTeamMember(app, actor, parsed.data)) ? done(`${parsed.data.name} এখন সাইন ইন করতে পারবেন।`) : checkFields({ email: "এই ইমেইল আগে থেকেই আছে" });
  }
  if (form.get("intent") === "update") {
    const parsed = parseForm(updateSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    const result = await updateTeamMember(app, actor, parsed.data);
    return result === "ok" ? done("সদস্যের তথ্য সেভ হয়েছে।") : failed(result === "last_owner" ? "অন্তত একজন চালু মালিক থাকতে হবে।" : "সদস্যকে পাওয়া যায়নি।");
  }
  return unknownAction();
}

const RoleSelect = ({ id, defaultValue }: { id: string; defaultValue: string }) => <SelectField label="দায়িত্ব" name="role" id={id} defaultValue={defaultValue}>{ROLES.map((item) => <option key={item} value={item}>{ROLE_LABEL[item]}</option>)}</SelectField>;

export default function Team({ loaderData: { rows, me } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="টিম">প্রত্যেককে আলাদা অ্যাকাউন্ট দিন। তাহলে কে কী করেছেন বোঝা যায়, আর কেউ চলে গেলে শুধু তাঁরটা বন্ধ করলেই হয়।</PageHead>
      <Panel className="mb-5 py-1 sm:py-1">
        {rows.map((row) => (
          <EditRow key={row.id} title={<>{row.name}{row.id === me && " (আপনি)"}</>} meta={`${row.email}${row.last_login_at ? `, শেষ সাইন ইন ${formatDateTime(row.last_login_at)}` : ", এখনো সাইন ইন করেননি"}`} tags={row.is_active ? <Tag tone={row.role === "owner" ? "good" : "plain"}>{ROLE_LABEL[row.role]}</Tag> : <Tag tone="bad">বন্ধ</Tag>}>
            <ActionForm intent="update" fields={{ id: row.id }}>
              {({ errors, busy }) => (
                <div className="grid gap-4 md:grid-cols-2">
                  <RoleSelect id={`role-${row.id}`} defaultValue={row.role} />
                  <TextField label="নতুন পাসওয়ার্ড" name="password" id={`password-${row.id}`} type="password" autoComplete="new-password" note="বদলাতে চাইলে" error={errors.password} hint="দিলে তিনি সব ডিভাইস থেকে সাইন আউট হয়ে যাবেন" />
                  <Check name="isActive" label="সাইন ইন করতে পারবেন" defaultChecked={row.is_active === 1} />
                  <Button className="justify-self-start md:col-span-2" disabled={busy}>সেভ করুন</Button>
                </div>
              )}
            </ActionForm>
          </EditRow>
        ))}
      </Panel>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="নতুন সদস্য">
          <ActionForm intent="add" clears>
            {({ errors, busy }) => (
              <div className="grid gap-4 md:grid-cols-2">
                <TextField label="নাম" name="name" error={errors.name} />
                <TextField label="ইমেইল" name="email" type="email" autoComplete="off" error={errors.email} />
                <RoleSelect id="role-new" defaultValue="staff" />
                <TextField label="প্রথম পাসওয়ার্ড" name="password" type="password" autoComplete="new-password" error={errors.password} hint="তাঁকে জানিয়ে দিন, সাইন ইন করে নিজে বদলে নেবেন" />
                <Button className="justify-self-start" disabled={busy}>যোগ করুন</Button>
              </div>
            )}
          </ActionForm>
        </Panel>
        <Panel title="কে কী পারবেন"><dl className="space-y-3">{ROLES.map((item) => <div key={item}><dt className="font-semibold">{ROLE_LABEL[item]}</dt><dd className="text-ink-soft">{ROLE_HELP[item]}</dd></div>)}</dl></Panel>
      </div>
    </>
  );
}
