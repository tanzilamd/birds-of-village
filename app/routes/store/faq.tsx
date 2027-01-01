import { ChevronDown } from "lucide-react";
import { ButtonLink } from "~/components/ui";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { listFaqs } from "~/server/services/content.server";
import type { Route } from "./+types/faq";

export const loader = async ({ context }: Route.LoaderArgs) => ({ faqs: await listFaqs(getApp(context).db) });

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const layout = layoutData(matches);
  const en = layout?.lang === "en";
  return pageSeo({
    layout, path: "/faq", title: en ? "Common questions" : "সাধারণ প্রশ্ন",
    jsonLd: [loaderData?.faqs.length ? { "@type": "FAQPage", mainEntity: loaderData.faqs.map((faq) => ({ "@type": "Question", name: en && faq.question_en ? faq.question_en : faq.question_bn, acceptedAnswer: { "@type": "Answer", text: en && faq.answer_en ? faq.answer_en : faq.answer_bn } })) } : null],
  });
}

export default function Faq({ loaderData }: Route.ComponentProps) {
  const { t, to, pick } = useLocale();
  return (
    <div className="wrap max-w-3xl pt-8 lg:pt-12">
      <h1 className="display text-3xl sm:text-4xl">{t.faq.title}</h1>
      <div className="mt-6 border-t border-line">
        {loaderData.faqs.map((faq) => (
          <details key={faq.id} className="group border-b border-line">
            <summary className="flex items-center justify-between gap-4 py-4 text-lg font-semibold">{pick(faq.question_bn, faq.question_en)}<ChevronDown className="shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <p className="pb-5 leading-relaxed whitespace-pre-line text-ink-soft">{pick(faq.answer_bn, faq.answer_en)}</p>
          </details>
        ))}
      </div>
      <p className="mt-10 flex flex-wrap items-center gap-4 text-lg font-semibold">{t.faq.more}<ButtonLink to={to("/contact")} variant="outline">{t.faq.ask}</ButtonLink></p>
    </div>
  );
}
