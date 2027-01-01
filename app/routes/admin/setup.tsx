import { z } from "zod";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { Gate } from "~/components/admin/gate";
import { Button, Notice, TextField } from "~/components/ui";
import { email, formValues, line, newPassword, parseForm } from "~/core/validation";
import { getApp } from "~/server/context.server";
import { createFirstOwner, recoverOwner, setupState, startSession } from "~/server/services/auth.server";
import { rememberOrigin } from "~/server/services/settings.server";
import type { Route } from "./+types/setup";

/**
 * Makes the very first owner account, or gives an owner a new password. Both need ADMIN_SETUP_TOKEN, a
 * secret that only someone who can open the Cloudflare account can set. Each token value works once.
 */
export async function loader({ context, url }: Route.LoaderArgs) {
  const state = await setupState(getApp(context));
  const recover = url.searchParams.get("recover") === "1";
  if (state === "done" && !recover) throw redirect("/admin/login");
  return { mode: state === "done" ? ("recover" as const) : state };
}

const token = z.string().trim().min(1, "সেটআপ টোকেন দিন").max(300);
const passwords = { password: newPassword, repeat: z.string() };
const same = (value: { password: string; repeat: string }) => value.password === value.repeat;
const mismatch = { path: ["repeat"], message: "দুটো পাসওয়ার্ড এক নয়" };
const setupSchema = z.object({ token, name: line("নাম", { min: 2, max: 80 }), email, ...passwords }).refine(same, mismatch);
const recoverSchema = z.object({ token, email, ...passwords }).refine(same, mismatch);

const REFUSED = "টোকেন বা ইমেইল মেলেনি, অথবা এই টোকেন আগে ব্যবহার হয়ে গেছে। Cloudflare-এ নতুন টোকেন বসিয়ে আবার চেষ্টা করুন।";

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const form = await request.formData();
  const values = formValues(form);
  if ((await setupState(app)) === "done") {
    const parsed = parseForm(recoverSchema, form);
    if (!parsed.ok) return data({ message: "", errors: parsed.errors, values }, { status: 400 });
    if (!(await recoverOwner(app, parsed.data))) return data({ message: REFUSED, errors: {}, values }, { status: 403 });
    throw redirect("/admin/login?changed=1");
  }
  const parsed = parseForm(setupSchema, form);
  if (!parsed.ok) return data({ message: "", errors: parsed.errors, values }, { status: 400 });
  const owner = await createFirstOwner(app, parsed.data);
  if (!owner) return data({ message: REFUSED, errors: {}, values }, { status: 403 });
  await rememberOrigin(app);
  throw redirect("/admin", { headers: { "Set-Cookie": await startSession(app, request, owner.id) } });
}

export const meta = () => [{ title: "প্রথম সেটআপ | Birds of Village" }, { name: "robots", content: "noindex, nofollow" }];

export default function Setup({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  const { mode } = loaderData;
  const errors: Record<string, string> = actionData?.errors ?? {};

  if (mode === "needs_token") {
    return (
      <Gate title="আগে একটি সেটআপ টোকেন লাগবে" text="এই টোকেন ছাড়া কেউ মালিকের অ্যাকাউন্ট বানাতে পারবে না।">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Cloudflare dashboard-এ Workers & Pages থেকে এই Worker খুলুন।</li>
          <li>Settings, তারপর Variables and Secrets-এ যান।</li>
          <li><code className="rounded bg-leaf-50 px-1">ADMIN_SETUP_TOKEN</code> নামে একটি Secret যোগ করুন। অন্তত ১৬ অক্ষরের এলোমেলো লেখা দিন।</li>
          <li>Deploy চাপুন, তারপর এই পাতা আবার খুলুন।</li>
        </ol>
        <p className="mt-4 text-ink-soft">নিজের কম্পিউটারে চালালে <code className="rounded bg-leaf-50 px-1">.dev.vars</code> ফাইলে একই নামে লিখুন। বিস্তারিত আছে docs ফোল্ডারে।</p>
      </Gate>
    );
  }

  const recover = mode === "recover";
  return (
    <Gate title={recover ? "নতুন পাসওয়ার্ড সেট করুন" : "মালিকের অ্যাকাউন্ট বানান"} text={recover ? "Cloudflare-এ ADMIN_SETUP_TOKEN-এ নতুন একটি মান বসান, তারপর সেটাই এখানে দিন। এটি শুধু মালিকের অ্যাকাউন্টের জন্য।" : "এই অ্যাকাউন্ট দিয়েই পুরো ওয়েবসাইট চালাবেন।"}>
      {actionData?.message && <Notice tone="bad" role="alert" className="mb-4">{actionData.message}</Notice>}
      <Form method="post" className="space-y-4">
        <TextField label="সেটআপ টোকেন" name="token" type="password" autoComplete="off" required error={errors.token} hint="Cloudflare-এ যেটি ADMIN_SETUP_TOKEN নামে দিয়েছেন" />
        {!recover && <TextField label="আপনার নাম" name="name" autoComplete="name" required defaultValue={actionData?.values.name} error={errors.name} />}
        <TextField label="ইমেইল" name="email" type="email" autoComplete="username" required defaultValue={actionData?.values.email} error={errors.email} />
        <TextField label="নতুন পাসওয়ার্ড" name="password" type="password" autoComplete="new-password" required minLength={10} error={errors.password} hint="অন্তত ১০ অক্ষর। অন্য কোথাও ব্যবহার করেননি এমন দিন" />
        <TextField label="পাসওয়ার্ড আবার লিখুন" name="repeat" type="password" autoComplete="new-password" required error={errors.repeat} />
        <Button className="w-full" size="lg" disabled={busy}>{busy ? "সেট হচ্ছে…" : recover ? "পাসওয়ার্ড বদলান" : "অ্যাকাউন্ট বানান"}</Button>
      </Form>
      {recover && <p className="mt-5 text-center"><Link to="/admin/login" className="text-leaf-700 underline underline-offset-4">সাইন ইন পাতায় ফিরুন</Link></p>}
    </Gate>
  );
}
