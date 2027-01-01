import { data } from "react-router";
import { TwoLanguageText } from "~/components/store/markdown";
import { Notice } from "~/components/ui";
import { markdownText } from "~/core/markdown";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { readSession } from "~/server/services/auth.server";
import { getPage } from "~/server/services/content.server";
import type { Route } from "./+types/page";

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const app = getApp(context);
  const page = await getPage(app.db, params.slug, { includeHidden: (await readSession(app, request)) !== null });
  if (!page) throw data(null, { status: 404 });
  const { owner_note: _, ...visible } = page;
  return { page: visible };
}

export function meta({ matches, loaderData, params }: Route.MetaArgs) {
  const layout = layoutData(matches);
  if (!layout || !loaderData) return [];
  const { page } = loaderData;
  const pick = (bn: string, en: string) => (layout.lang === "en" && en ? en : bn);
  return pageSeo({ layout, path: `/p/${params.slug}`, title: pick(page.title_bn, page.title_en), description: markdownText(pick(page.body_bn, page.body_en)), hidden: !page.is_published });
}

export default function InfoPage({ loaderData }: Route.ComponentProps) {
  const { t, pick, date } = useLocale();
  const { page } = loaderData;
  return (
    <article className="wrap max-w-3xl pt-8 lg:pt-12">
      {!page.is_published && <Notice tone="warn" className="mb-6">{t.common.preview}</Notice>}
      <h1 className="display mb-6 text-3xl sm:text-4xl">{pick(page.title_bn, page.title_en)}</h1>
      <TwoLanguageText bn={page.body_bn} en={page.body_en} />
      {page.updated_at > 0 && <p className="mt-10 text-[0.95rem] text-ink-soft">{t.guides.updated} {date(page.updated_at)}</p>}
    </article>
  );
}
