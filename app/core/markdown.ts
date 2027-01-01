/**
 * A deliberately small Markdown dialect for guides, pages and product descriptions.
 *
 * The parser returns plain data that React renders as elements. Raw HTML is never produced or
 * accepted, so nothing typed into the editor can run as code on a customer's phone.
 *
 * Supported: ## to #### headings, paragraphs, **bold**, *italic*, [link](url), - lists, 1. lists,
 * > quotes, > [!info] / [!warning] / [!danger] notes, --- lines, | tables |, ![alt](/media/...),
 * @[video](YouTube link) and @[product](slug).
 */
import { parseYouTubeId } from "./youtube";
import { SLUG_PATTERN } from "./text";

export type Inline =
  | { t: "text"; v: string }
  | { t: "b"; c: Inline[] }
  | { t: "i"; c: Inline[] }
  | { t: "a"; href: string; c: Inline[] }
  | { t: "br" };

export type NoteKind = "info" | "warning" | "danger";

export type Block =
  | { t: "h"; level: 2 | 3 | 4; id: string; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] }
  | { t: "quote"; c: Block[] }
  | { t: "note"; kind: NoteKind; c: Block[] }
  | { t: "img"; src: string; alt: string }
  | { t: "video"; id: string }
  | { t: "product"; slug: string }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] }
  | { t: "hr" };

const MAX_DEPTH = 4;

/** Only web, mail, phone and same-site links survive. Everything else is shown as plain text. */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^\/(?![/\\])/.test(href) || /^#[\w-]+$/.test(href)) return href;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(href) && !/[\s<>"]/.test(href)) return href;
  return null;
}

const safeImage = (raw: string): string | null => (/^\/media\/[\w./-]+$/.test(raw) && !raw.includes("..") ? raw : null);

export function parseInline(source: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ t: "text", v: text });
    text = "";
  };
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    if (rest[0] === "\\" && /[\\*_[\]()#>|!@-]/.test(rest[1] ?? "")) {
      text += rest[1];
      i += 2;
      continue;
    }
    if (rest[0] === "\n") {
      flush();
      out.push({ t: "br" });
      i += 1;
      continue;
    }
    if (depth < MAX_DEPTH) {
      const bold = /^\*\*(?=\S)([\s\S]*?\S)\*\*/.exec(rest);
      if (bold) {
        flush();
        out.push({ t: "b", c: parseInline(bold[1]!, depth + 1) });
        i += bold[0].length;
        continue;
      }
      const italic = /^\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/.exec(rest);
      if (italic) {
        flush();
        out.push({ t: "i", c: parseInline(italic[1]!, depth + 1) });
        i += italic[0].length;
        continue;
      }
      const link = /^\[([^\]\n]+)\]\(([^)\n]+)\)/.exec(rest);
      if (link) {
        const href = safeHref(link[2]!);
        if (href) {
          flush();
          out.push({ t: "a", href, c: parseInline(link[1]!, depth + 1) });
        } else text += link[1];
        i += link[0].length;
        continue;
      }
    }
    text += rest[0];
    i += 1;
  }
  flush();
  return out;
}

const splitRow = (line: string): string[] =>
  line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.trim());

export function parseMarkdown(source: string, depth = 0): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let heading = 0;
  let i = 0;

  const isBlockStart = (line: string) =>
    /^(#{2,4}\s|>\s?|[-*]\s+|\d+[.)]\s+|-{3,}\s*$|!\[|@\[|\|)/.test(line);

  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const head = /^(#{2,4})\s+(.+?)\s*#*$/.exec(line);
    if (head) {
      heading += 1;
      blocks.push({ t: "h", level: head[1]!.length as 2 | 3 | 4, id: `section-${heading}`, c: parseInline(head[2]!) });
      i += 1;
      continue;
    }

    if (/^-{3,}\s*$/.test(line)) {
      blocks.push({ t: "hr" });
      i += 1;
      continue;
    }

    const image = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line);
    if (image) {
      const src = safeImage(image[2]!.trim());
      if (src) blocks.push({ t: "img", src, alt: image[1]! });
      i += 1;
      continue;
    }

    const embed = /^@\[(video|product)\]\(([^)]+)\)\s*$/.exec(line);
    if (embed) {
      const value = embed[2]!.trim();
      if (embed[1] === "video") {
        const id = parseYouTubeId(value);
        if (id) blocks.push({ t: "video", id });
      } else if (SLUG_PATTERN.test(value)) blocks.push({ t: "product", slug: value });
      i += 1;
      continue;
    }

    if (/^>\s?/.test(line) && depth < MAX_DEPTH) {
      const inner: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]!)) {
        inner.push(lines[i]!.replace(/^>\s?/, ""));
        i += 1;
      }
      const kind = /^\[!(info|warning|danger)\]\s*$/i.exec(inner[0] ?? "");
      if (kind) blocks.push({ t: "note", kind: kind[1]!.toLowerCase() as NoteKind, c: parseMarkdown(inner.slice(1).join("\n"), depth + 1) });
      else blocks.push({ t: "quote", c: parseMarkdown(inner.join("\n"), depth + 1) });
      continue;
    }

    if (/^\|/.test(line) && /^\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      const headCells = splitRow(line);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && /^\|/.test(lines[i]!)) {
        const cells = splitRow(lines[i]!);
        rows.push(headCells.map((_, index) => parseInline(cells[index] ?? "")));
        i += 1;
      }
      blocks.push({ t: "table", head: headCells.map((cell) => parseInline(cell)), rows });
      continue;
    }

    const marker = /^([-*]|\d+[.)])\s+/.exec(line);
    if (marker) {
      const ordered = /\d/.test(marker[1]!);
      const pattern = ordered ? /^\d+[.)]\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      while (i < lines.length && lines[i]!.trim()) {
        if (pattern.test(lines[i]!)) items.push(lines[i]!.replace(pattern, ""));
        else if (/^\s{2,}\S/.test(lines[i]!) && items.length) items[items.length - 1] += `\n${lines[i]!.trim()}`;
        else break;
        i += 1;
      }
      blocks.push({ t: ordered ? "ol" : "ul", items: items.map((item) => parseInline(item)) });
      continue;
    }

    const paragraph: string[] = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i]!.trim() && !isBlockStart(lines[i]!)) {
      paragraph.push(lines[i]!.trim());
      i += 1;
    }
    blocks.push({ t: "p", c: parseInline(paragraph.join("\n")) });
  }
  return blocks;
}

export const inlineText = (nodes: Inline[]): string =>
  nodes.map((node) => (node.t === "text" ? node.v : node.t === "br" ? " " : inlineText(node.c))).join("");

export function blocksText(blocks: Block[]): string {
  const out: string[] = [];
  for (const block of blocks) {
    if (block.t === "h" || block.t === "p") out.push(inlineText(block.c));
    else if (block.t === "ul" || block.t === "ol") out.push(...block.items.map(inlineText));
    else if (block.t === "quote" || block.t === "note") out.push(blocksText(block.c));
    else if (block.t === "table") out.push(...block.head.map(inlineText), ...block.rows.flat().map(inlineText));
  }
  return out.filter(Boolean).join(" ");
}

export const markdownText = (source: string): string => blocksText(parseMarkdown(source));

/** Slugs of products embedded in the text, so the page can load them in one query. */
export function embeddedProducts(blocks: Block[]): string[] {
  const slugs = new Set<string>();
  const walk = (list: Block[]) => {
    for (const block of list) {
      if (block.t === "product") slugs.add(block.slug);
      if (block.t === "quote" || block.t === "note") walk(block.c);
    }
  };
  walk(blocks);
  return [...slugs].slice(0, 20);
}

/** Bengali readers average roughly 180 words a minute on screen. */
export const readingMinutes = (source: string): number =>
  Math.max(1, Math.round(markdownText(source).split(/\s+/).filter(Boolean).length / 180));
