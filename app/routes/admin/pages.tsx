import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { PageHead, Panel, Tag } from "~/components/admin/parts";
import { getApp, requireArea } from "~/server/context.server";
import { listPages } from "~/server/services/content.server";
import type { Route } from "./+types/pages";

export const middleware = [requireArea("content")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ rows: (await listPages(getApp(context).db)).map(({ slug, title_bn, is_published, owner_note }) => ({ slug, title_bn, is_published, owner_note })) });

export default function Pages({ loaderData: { rows } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="তথ্যের পাতা">পরিচিতি, নীতিমালা আর শর্তাবলি। প্রকাশ করলে ওয়েবসাইটের নিচের মেনুতে দেখাবে।</PageHead>
      <Panel className="py-1 sm:py-1">
        <ul>
          {rows.map((row) => (
            <li key={row.slug} className="border-b border-line last:border-0">
              <Link to={`/admin/pages/${row.slug}`} className="flex min-h-16 items-center gap-3 py-2.5 leading-snug hover:text-leaf-700"><span className="flex-1"><strong className="font-semibold">{row.title_bn}</strong>{!row.is_published && row.owner_note && <span className="block text-[0.95rem] text-ink-soft">{row.owner_note}</span>}</span>{row.is_published ? <Tag tone="good">প্রকাশিত</Tag> : <Tag tone="warn">আপনার দেখা বাকি</Tag>}<ChevronRight size={18} className="text-ink-soft" aria-hidden /></Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
