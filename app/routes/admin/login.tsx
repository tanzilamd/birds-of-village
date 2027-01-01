import { z } from "zod";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { Gate } from "~/components/admin/gate";
import { Button, Notice, TextField } from "~/components/ui";
import { email, parseForm } from "~/core/validation";
import { getApp } from "~/server/context.server";
import { login, readSession, setupState, startSession } from "~/server/services/auth.server";
import { rememberOrigin } from "~/server/services/settings.server";
import type { Route } from "./+types/login";

/** Only pages inside the dashboard. Anything else, such as another website's address, is ignored. */
const safeNext = (url: URL): string => {
  const next = url.searchParams.get("next") ?? "";
  return /^\/admin(\/[\w\-/]*)?(\?[^\s\\]*)?$/.test(next) ? next : "/admin";
};

export async function loader({ context, request, url }: Route.LoaderArgs) {
  const app = getApp(context);
  if ((await setupState(app)) !== "done") throw redirect("/admin/setup");
  if (await readSession(app, request)) throw redirect(safeNext(url));
  return { changed: url.searchParams.get("changed") === "1" };
}

const schema = z.object({ email, password: z.string().min(1).max(200) });

export async function action({ context, request, url }: Route.ActionArgs) {
  const app = getApp(context);
  const form = await request.formData();
  const parsed = parseForm(schema, form);
  const typed = String(form.get("email") ?? "").slice(0, 200);
  if (!parsed.ok) return data({ message: "ইমেইল ও পাসওয়ার্ড দুটোই দিন।", email: typed }, { status: 400 });
  const result = await login(app, parsed.data.email, parsed.data.password);
  if (!result.ok) {
    return result.reason === "locked"
      ? data({ message: "অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।", email: typed }, { status: 429 })
      : data({ message: "ইমেইল বা পাসওয়ার্ড মেলেনি।", email: typed }, { status: 401 });
  }
  await rememberOrigin(app);
  throw redirect(safeNext(url), { headers: { "Set-Cookie": await startSession(app, request, result.user.id) } });
}

export const meta = () => [{ title: "সাইন ইন | Birds of Village" }, { name: "robots", content: "noindex, nofollow" }];

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <Gate title="ব্যবস্থাপনায় সাইন ইন">
      {loaderData.changed && !actionData && <Notice tone="good" className="mb-4">নতুন পাসওয়ার্ড সেট হয়েছে। এখন সাইন ইন করুন।</Notice>}
      {actionData && <Notice tone="bad" role="alert" className="mb-4">{actionData.message}</Notice>}
      <Form method="post" className="space-y-4">
        <TextField label="ইমেইল" name="email" type="email" autoComplete="username" defaultValue={actionData?.email} required autoFocus />
        <TextField label="পাসওয়ার্ড" name="password" type="password" autoComplete="current-password" required />
        <Button className="w-full" size="lg" disabled={busy}>{busy ? "দেখা হচ্ছে…" : "সাইন ইন করুন"}</Button>
      </Form>
      <p className="mt-5 text-center"><Link to="/admin/setup?recover=1" className="text-leaf-700 underline underline-offset-4">পাসওয়ার্ড ভুলে গেছেন?</Link></p>
    </Gate>
  );
}
