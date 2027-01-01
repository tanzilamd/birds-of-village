import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useRouteError } from "react-router";
import { NestPot } from "~/components/art/birds";
import { buttonClass } from "~/components/ui";
import { stripLang } from "~/core/lang";
import { localeFor } from "~/i18n";
import "./app.css";

export const links = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/icon-192.png", type: "image/png", sizes: "192x192" },
  { rel: "apple-touch-icon", href: "/icon-192.png" },
  { rel: "manifest", href: "/manifest.webmanifest" },
];

function usePageLang() {
  const { pathname } = useLocation();
  return stripLang(pathname) === pathname ? "bn" : "en";
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={usePageLang()}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#1b4d3a" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

/** The last safety net. It uses no data, because nothing may have loaded. */
export function ErrorBoundary() {
  const error = useRouteError();
  const locale = localeFor(usePageLang());
  const { t } = locale;
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const missing = status === 404;
  const message = isRouteErrorResponse(error) && status === 403 && typeof error.data === "string" ? error.data : null;
  return (
    <main className="wrap grid min-h-dvh place-content-center justify-items-center gap-4 py-16 text-center">
      <title>{missing ? t.errors.notFound : t.errors.server}</title>
      <NestPot tone="sky" className="w-40" />
      <h1 className="display text-3xl">{message ?? (missing ? t.errors.notFound : t.errors.server)}</h1>
      {!message && <p className="max-w-md text-ink-soft">{missing ? t.errors.notFoundText : t.errors.serverText}</p>}
      <a href={locale.to("/")} className={buttonClass("primary")}>{t.nav.home}</a>
    </main>
  );
}
