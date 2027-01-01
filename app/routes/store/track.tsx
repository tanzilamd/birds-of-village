import { data, Form, redirect, useNavigation } from "react-router";
import { NestPot } from "~/components/art/birds";
import { Button, Notice, TextField } from "~/components/ui";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { lookupOrder, normalizeOrderNo } from "~/server/services/orders.server";
import type { Route } from "./+types/track";

export const loader = ({ url }: Route.LoaderArgs) => ({ orderNo: normalizeOrderNo(url.searchParams.get("order") ?? "") ?? "" });

export async function action({ context, request, params }: Route.ActionArgs) {
  const form = await request.formData();
  const orderNo = String(form.get("order") ?? "").slice(0, 40);
  const result = await lookupOrder(getApp(context), request, orderNo, String(form.get("phone") ?? "").slice(0, 40));
  if (!result.ok) return data({ error: result.reason, orderNo }, { status: result.reason === "slow_down" ? 429 : 404 });
  return redirect(`${params.lang ? "/en" : ""}/order/${result.orderNo}`, { headers: { "Set-Cookie": result.setCookie } });
}

export const meta = ({ matches }: Route.MetaArgs) => {
  const layout = layoutData(matches);
  return pageSeo({ layout, path: "/track", title: layout?.lang === "en" ? "Track your order" : "অর্ডার ট্র্যাক করুন" });
};

export default function Track({ loaderData, actionData }: Route.ComponentProps) {
  const { t } = useLocale();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="wrap grid max-w-4xl items-center gap-10 pt-8 lg:grid-cols-[1fr_1.3fr] lg:pt-16">
      <NestPot tone="teal" bird="parakeet" className="mx-auto hidden w-64 lg:block" />
      <div>
        <h1 className="display text-3xl sm:text-4xl">{t.track.title}</h1>
        <p className="mt-2 text-lg text-ink-soft">{t.track.text}</p>
        {actionData && <Notice tone="bad" role="alert" className="mt-5">{t.track.errors[actionData.error]}</Notice>}
        <Form method="post" className="mt-6 space-y-4">
          <TextField label={t.track.number} name="order" required defaultValue={actionData?.orderNo ?? loaderData.orderNo} hint={t.track.numberHint} autoComplete="off" inputMode="text" />
          <TextField label={t.track.phone} name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="01XXXXXXXXX" />
          <Button size="lg" className="w-full sm:w-auto" disabled={busy}>{busy ? t.track.finding : t.track.submit}</Button>
        </Form>
      </div>
    </div>
  );
}
