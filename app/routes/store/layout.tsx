import hindBengali from "@fontsource/hind-siliguri/files/hind-siliguri-bengali-400-normal.woff2?url";
import alkatraBengali from "@fontsource-variable/alkatra/files/alkatra-bengali-wght-normal.woff2?url";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { data, isRouteErrorResponse, Outlet, type ShouldRevalidateFunctionArgs } from "react-router";
import { NestPot } from "~/components/art/birds";
import { BottomNav, Footer, Header } from "~/components/store/chrome";
import { Missing } from "~/components/store/missing";
import { ToastProvider } from "~/components/toast";
import { pick } from "~/core/lang";
import { LocaleProvider, useLocale } from "~/i18n";
import type { LayoutData } from "~/seo";
import { getApp } from "~/server/context.server";
import { readSession } from "~/server/services/auth.server";
import { loadSite } from "~/server/services/settings.server";
import type { Route } from "./+types/layout";

export async function loader({ params, context, request }: Route.LoaderArgs) {
  const app = getApp(context);
  const { site, maintenance } = await loadSite(app);
  const { language, store } = site.settings;
  const lang = params.lang === "en" && language.englishEnabled ? "en" : "bn";
  if (maintenance.enabled && !(await readSession(app, request))) {
    throw data({ maintenance: pick(lang, maintenance.messageBn, maintenance.messageEn), name: store.name }, { status: 503, headers: { "Retry-After": "1800" } });
  }
  const answer: LayoutData = { lang, origin: app.origin, site };
  // "/xyz/shop" reaches this file too, with "xyz" where a language belongs.
  return params.lang === undefined || params.lang === lang ? answer : data({ ...answer, missing: true }, { status: 404 });
}

/** Lets the closed shop tell search engines when to come back. */
export const headers = ({ errorHeaders, loaderHeaders }: Route.HeadersArgs) => errorHeaders ?? loaderHeaders;

/** Shop name, menus and contact details do not change while someone browses, so they are not fetched again. */
export const shouldRevalidate = ({ currentParams, nextParams }: ShouldRevalidateFunctionArgs) => currentParams.lang !== nextParams.lang;

function Frame({ lang, site, children }: Pick<LayoutData, "lang" | "site"> & { children: ReactNode }) {
  if (lang === "bn") for (const font of [hindBengali, alkatraBengali]) preload(font, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <LocaleProvider lang={lang}>
      <ToastProvider>
        <SkipLink />
        <Header site={site} />
        <main id="content" tabIndex={-1} className="outline-none">{children}</main>
        <Footer site={site} />
        <BottomNav />
      </ToastProvider>
    </LocaleProvider>
  );
}

export default function StoreLayout({ loaderData }: Route.ComponentProps) {
  return <Frame lang={loaderData.lang} site={loaderData.site}>{loaderData.missing ? <Missing /> : <Outlet />}</Frame>;
}

const SkipLink = () => {
  const { t } = useLocale();
  return <a href="#content" className="sr-only z-50 rounded-control bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">{t.nav.skip}</a>;
};

/** A missing page keeps the menus, so nobody is stuck on an old link. Maintenance mode also arrives here. */
export function ErrorBoundary({ error, loaderData }: Route.ErrorBoundaryProps) {
  if (isRouteErrorResponse(error)) {
    if (error.status === 404 && loaderData) return <Frame lang={loaderData.lang} site={loaderData.site}><Missing /></Frame>;
    if (error.status === 503 && error.data?.maintenance) {
      return (
        <main className="wrap grid min-h-dvh place-content-center justify-items-center gap-4 py-16 text-center">
          <title>{error.data.name}</title>
          <NestPot tone="marigold" bird="cockatiel" className="w-44" />
          <h1 className="display text-3xl">{error.data.name}</h1>
          <p className="max-w-md text-lg">{error.data.maintenance}</p>
        </main>
      );
    }
  }
  throw error;
}
