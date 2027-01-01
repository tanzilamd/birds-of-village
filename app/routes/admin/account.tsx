import { z } from "zod";
import { ActionForm, PageHead, Panel, Tag } from "~/components/admin/parts";
import { Button, TextField } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { ROLE_LABEL } from "~/core/permissions";
import { newPassword, parseForm } from "~/core/validation";
import { adminContext, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, unknownAction } from "~/server/outcome.server";
import { changeOwnPassword, endOtherSessions, listOwnSessions } from "~/server/services/auth.server";
import type { Route } from "./+types/account";

export const middleware = [requireArea("dashboard")];

/** Turns a long browser description into "Chrome, Android". */
function deviceName(agent: string): string {
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /SamsungBrowser/.test(agent) ? "Samsung Internet" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "ব্রাউজার";
  const system = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iPhone বা iPad" : /Windows/.test(agent) ? "Windows" : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return [browser, system].filter(Boolean).join(", ");
}

export async function loader({ context }: Route.LoaderArgs) {
  const session = context.get(adminContext);
  const { name, email, role } = session.user;
  const sessions = await listOwnSessions(getApp(context), session);
  return { name, email, role, sessions: sessions.map(({ user_agent, ...row }) => ({ ...row, device: deviceName(user_agent) })) };
}

const schema = z.object({ current: z.string().min(1, "এখনকার পাসওয়ার্ড দিন").max(200), password: newPassword, repeat: z.string() }).refine((value) => value.password === value.repeat, { path: ["repeat"], message: "দুটো পাসওয়ার্ড এক নয়" });

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const session = context.get(adminContext);
  const form = await request.formData();
  if (form.get("intent") === "password") {
    const parsed = parseForm(schema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    return (await changeOwnPassword(app, session, parsed.data.current, parsed.data.password)) ? done("পাসওয়ার্ড বদলেছে। অন্য সব ডিভাইস থেকে সাইন আউট হয়ে গেছে।") : checkFields({ current: "এখনকার পাসওয়ার্ড মেলেনি" });
  }
  if (form.get("intent") === "end-others") {
    await endOtherSessions(app, session);
    return done("অন্য সব ডিভাইস থেকে সাইন আউট করা হয়েছে।");
  }
  return unknownAction();
}

export default function Account({ loaderData: { name, email, role, sessions } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="আমার অ্যাকাউন্ট">{name}, {email}, {ROLE_LABEL[role]}</PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="পাসওয়ার্ড বদলান">
          <ActionForm intent="password" clears className="space-y-4">
            {({ errors, busy }) => (
              <>
                <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
                <TextField label="এখনকার পাসওয়ার্ড" name="current" type="password" autoComplete="current-password" error={errors.current} />
                <TextField label="নতুন পাসওয়ার্ড" name="password" type="password" autoComplete="new-password" error={errors.password} hint="অন্তত ১০ অক্ষর" />
                <TextField label="আবার লিখুন" name="repeat" type="password" autoComplete="new-password" error={errors.repeat} />
                <Button disabled={busy}>পাসওয়ার্ড বদলান</Button>
              </>
            )}
          </ActionForm>
        </Panel>
        <Panel title="যেখানে সাইন ইন করা আছে" text="চেনা নয় এমন ডিভাইস দেখলে সাইন আউট করে পাসওয়ার্ড বদলান।">
          <ul className="border-t border-line">{sessions.map((row) => <li key={row.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 leading-snug"><span>{row.device}<span className="block text-[0.95rem] text-ink-soft">শেষ ব্যবহার {formatDateTime(row.last_seen_at)}</span></span>{row.current && <Tag tone="good">এই ডিভাইস</Tag>}</li>)}</ul>
          {sessions.length > 1 && <ActionForm intent="end-others" className="mt-4">{({ busy }) => <Button variant="outline" size="sm" disabled={busy}>অন্য সব ডিভাইস থেকে সাইন আউট</Button>}</ActionForm>}
        </Panel>
      </div>
    </>
  );
}
