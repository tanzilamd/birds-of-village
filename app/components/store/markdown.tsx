import { Info, OctagonAlert, TriangleAlert } from "lucide-react";
import { Fragment } from "react";
import { Link } from "react-router";
import type { Lang } from "~/core/lang";
import { type Block, type Inline, parseMarkdown } from "~/core/markdown";
import { useLocale } from "~/i18n";
import type { ProductCard as Product } from "~/server/services/catalog.server";
import { ProductCard } from "./product-card";
import { VideoPlayer } from "./video";

const NOTE = {
  info: { icon: Info, className: "bg-[#eaf4fb] border-pot-sky" },
  warning: { icon: TriangleAlert, className: "bg-millet-100 border-millet-500" },
  danger: { icon: OctagonAlert, className: "bg-danger-soft border-danger" },
} as const;

function Text({ nodes }: { nodes: Inline[] }) {
  const { to } = useLocale();
  return nodes.map((node, index) => {
    if (node.t === "text") return <Fragment key={index}>{node.v}</Fragment>;
    if (node.t === "br") return <br key={index} />;
    if (node.t === "b") return <strong key={index}><Text nodes={node.c} /></strong>;
    if (node.t === "i") return <em key={index}><Text nodes={node.c} /></em>;
    if (node.href.startsWith("/") && !node.href.startsWith("/media/")) return <Link key={index} to={to(node.href)}><Text nodes={node.c} /></Link>;
    return <a key={index} href={node.href} {...(/^https?:/.test(node.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}><Text nodes={node.c} /></a>;
  });
}

function BlockView({ block, products }: { block: Block; products: Product[] }) {
  if (block.t === "h") {
    const Heading = `h${block.level}` as "h2" | "h3" | "h4";
    return <Heading id={block.id}><Text nodes={block.c} /></Heading>;
  }
  if (block.t === "p") return <p><Text nodes={block.c} /></p>;
  if (block.t === "ul" || block.t === "ol") {
    const List = block.t;
    return <List>{block.items.map((item, index) => <li key={index}><Text nodes={item} /></li>)}</List>;
  }
  if (block.t === "quote") return <blockquote><Blocks blocks={block.c} products={products} /></blockquote>;
  if (block.t === "note") {
    const { icon: Icon, className } = NOTE[block.kind];
    return (
      <aside className={`flex gap-3 rounded-control border-l-4 px-4 py-3 text-[1.05rem] ${className}`}>
        <Icon size={22} className="mt-1 shrink-0" aria-hidden />
        <div className="space-y-2"><Blocks blocks={block.c} products={products} /></div>
      </aside>
    );
  }
  if (block.t === "img") return <img src={block.src} alt={block.alt} loading="lazy" decoding="async" />;
  if (block.t === "video") return <VideoPlayer youtubeId={block.id} title="YouTube" />;
  if (block.t === "product") {
    const product = products.find((item) => item.slug === block.slug);
    return product ? <div className="max-w-60"><ProductCard product={product} /></div> : null;
  }
  if (block.t === "table") {
    return (
      <div className="table-scroll" tabIndex={0} role="group">
        <table>
          <thead><tr>{block.head.map((cell, index) => <th key={index} scope="col"><Text nodes={cell} /></th>)}</tr></thead>
          <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><Text nodes={cell} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  return <hr />;
}

export const Blocks = ({ blocks, products = [] }: { blocks: Block[]; products?: Product[] }) => blocks.map((block, index) => <BlockView key={index} block={block} products={products} />);

/** Renders owner-written text. The parser never produces HTML, so nothing here can inject any. */
export const Markdown = ({ source, products, className = "prose-bov", lang }: { source: string; products?: Product[]; className?: string; lang?: Lang }) => (
  <div className={className} lang={lang}><Blocks blocks={parseMarkdown(source)} products={products} /></div>
);

/** Text the owner wrote in one or both languages. English readers are told when only Bengali exists. */
export function TwoLanguageText({ bn, en, products }: { bn: string; en: string; products?: Product[] }) {
  const { lang, t } = useLocale();
  if (lang === "bn" || en) return <Markdown source={lang === "en" ? en : bn} products={products} />;
  return (
    <>
      <p className="mb-6 text-ink-soft">{t.common.onlyBengali}</p>
      <Markdown source={bn} products={products} lang="bn" />
    </>
  );
}
