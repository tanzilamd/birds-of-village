/**
 * npm run manuals:pdf   turns docs/*.md into docs/pdf/*.pdf, and docs/00-start-here.md into START-HERE.pdf.
 *
 * Run it after changing a manual. The Markdown files are the originals, never edit a PDF.
 * Set CHROME_PATH to use an installed browser, or run `npx playwright install chromium` once.
 */
import { chromium } from "@playwright/test";
import { Marked } from "marked";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const WORK = ".wrangler/pdf";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const font = (path) => `url(data:font/woff2;base64,${readFileSync(`node_modules/${path}`).toString("base64")}) format("woff2")`;
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const LABELS = { NOTE: "জেনে রাখুন", TIP: "পরামর্শ", IMPORTANT: "জরুরি", WARNING: "সাবধান" };

const faces = [400, 600, 700].flatMap((weight) => [["bengali", "U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1"], ["latin", "U+0000-024F,U+2000-206F,U+2190-21FF"]]
  .map(([script, range]) => `@font-face{font-family:"Hind Siliguri";font-weight:${weight};src:${font(`@fontsource/hind-siliguri/files/hind-siliguri-${script}-${weight}-normal.woff2`)};unicode-range:${range}}`));
for (const [script, range] of [["bengali", "U+0951-0952,U+0964-0965,U+0980-09FE,U+200C-200D,U+25CC"], ["latin", "U+0000-024F,U+2000-206F"]]) {
  faces.push(`@font-face{font-family:"Alkatra";font-weight:400 700;src:${font(`@fontsource-variable/alkatra/files/alkatra-${script}-wght-normal.woff2`)};unicode-range:${range}}`);
}

const css = (title) => `
${faces.join("\n")}
@page{size:A4;margin:17mm 16mm 18mm;
  @bottom-left{content:"Birds of Village, ${title.replace(/"/g, "'")}";font:9pt "Hind Siliguri";color:#5b6b62}
  @bottom-right{content:counter(page,bengali) " / " counter(pages,bengali);font:9pt "Hind Siliguri";color:#5b6b62}}
:root{color:#1d2b24;font:11pt/1.62 "Hind Siliguri",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0}
header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #1b4d3a;padding-bottom:12px;margin-bottom:18px}
header svg{width:58px;height:58px;flex:none}
header p{margin:0;color:#5b6b62;font-size:10pt;line-height:1.4}
h1{font:600 25pt/1.25 "Alkatra","Hind Siliguri",sans-serif;color:#1b4d3a;margin:0}
h2{font:600 16.5pt/1.35 "Alkatra","Hind Siliguri",sans-serif;color:#1b4d3a;margin:15px 0 7px;padding-top:11px}
h3{font-size:12.5pt;font-weight:700;margin:13px 0 5px;padding-top:5px}
/* The space above a heading is padding, so vowel signs at the top of a page are not cut off. */
h1,h2,h3{break-after:avoid;break-inside:avoid}
p{margin:0 0 9px;orphans:2;widows:2}
p:has(+pre),p:has(+table),p:has(+ul),p:has(+ol),p:has(+p.row){break-after:avoid}
ul,ol{margin:0 0 10px;padding-left:22px}
ol{list-style-type:bengali}
li{margin:0 0 4px}
li>p{margin:0 0 4px}
li::marker{color:#1b4d3a;font-weight:600}
ul.contents{columns:2;column-gap:28px;list-style:none;padding:0;margin-bottom:18px}
ul.contents li{break-inside:avoid}
li.task{list-style:none;margin-left:-22px;padding-left:24px;position:relative}
li.task::before{content:"";position:absolute;left:1px;top:4px;width:12px;height:12px;border:1.5px solid #1b4d3a;border-radius:3px}
a{color:#1b4d3a;text-decoration:underline;text-decoration-thickness:.6px;text-underline-offset:2.5px}
strong{font-weight:600}
code{font:.86em/1.5 "DejaVu Sans Mono","Hind Siliguri",monospace;background:#eef3ec;border-radius:3px;padding:.5px 4px;overflow-wrap:anywhere}
pre{background:#eef3ec;border-radius:6px;padding:9px 12px;margin:4px 0 12px;break-inside:avoid;white-space:pre-wrap}
pre.long{break-inside:auto}
pre code{background:none;padding:0;font-size:8.6pt;line-height:1.55}
table{border-collapse:collapse;width:100%;margin:4px 0 13px;font-size:10pt;line-height:1.5}
thead{display:table-header-group}
tr{break-inside:avoid}
th{background:#1b4d3a;color:#fff;text-align:left;font-weight:600}
th,td{padding:5px 8px;border:1px solid #cdd8cf;vertical-align:top}
th a{color:#fff}
th code{background:none;color:inherit;padding:0}
tbody tr:nth-child(even){background:#f7f9f4}
th.answer{width:34%}
td.answer{background:#fff}
img,svg.figure{max-width:100%;height:auto;border-radius:6px}
img{border:1px solid #cdd8cf}
svg.figure{display:block;width:100%;margin:4px 0 14px}
img.right{float:right;margin:4px 0 12px 18px}
img.alone{display:block;margin:4px 0 12px}
p.row{display:flex;gap:12px;align-items:flex-start}
p.row img{min-width:0;flex:0 1 auto}
.clear{clear:both}
.keep{display:flow-root;break-inside:avoid}
aside{border-left:4px solid #1b4d3a;background:#eef3ec;border-radius:0 6px 6px 0;padding:8px 13px 1px;margin:4px 0 14px;display:flow-root;break-inside:avoid}
aside>b{display:block;color:#1b4d3a}
aside.warning,aside.important{border-color:#b23f1b;background:#fcf0ea}
aside.warning>b,aside.important>b{color:#b23f1b}
blockquote{margin:4px 0 12px;padding-left:13px;border-left:3px solid #cdd8cf}
`;

/** Drawings go in as code, so they use the embedded Bengali font and stay sharp on paper. */
const drawing = (path, alt) => readFileSync(`docs/${path}`, "utf8").replace(/<svg /, `<svg class="figure" aria-label="${escape(alt)}" `).replace(/ width="\d+" height="\d+"/, "").replace(/id="([\w-]+)"/g, `id="${path.replace(/\W/g, "")}-$1"`).replace(/url\(#([\w-]+)\)/g, `url(#${path.replace(/\W/g, "")}-$1)`);

const marked = new Marked({ gfm: true });
marked.use({
  renderer: {
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      // The other manuals are separate files on paper, so a link between them becomes plain words.
      return /^https?:|^mailto:|^#/.test(href) ? `<a href="${escape(href)}">${text}</a>` : text;
    },
    blockquote({ tokens }) {
      const body = this.parser.parse(tokens);
      const kind = /^<p>\[!(NOTE|TIP|IMPORTANT|WARNING)\]\s*(?:<br>)?/.exec(body);
      if (!kind) return `<blockquote>${body}</blockquote>`;
      return `<aside class="${kind[1].toLowerCase()}"><b>${LABELS[kind[1]]}</b><p>${body.slice(kind[0].length).replace(/\n(?=[^<\n])/g, "<br>")}</aside>`;
    },
    listitem(item) {
      return item.task ? `<li class="task">${this.parser.parse(item.tokens.filter((token) => token.type !== "checkbox"), item.loose).replace(/<input[^>]*>\s*/g, "")}</li>` : `<li>${this.parser.parse(item.tokens, item.loose)}</li>`;
    },
    code({ text }) {
      return `<pre${text.split("\n").length > 55 ? ' class="long"' : ""}><code>${escape(text)}</code></pre>`;
    },
    hr: () => "",
  },
});

/** A picture beside the text only helps on the same page, so its part of the section moves as one piece. */
function keepTogether(html) {
  const [clear, picture] = ['<div class="clear"></div>', '<img class="right"'];
  return html.split(clear).map((part) => {
    if (!part.includes(picture)) return part;
    const start = Math.max(part.lastIndexOf("<h2", part.indexOf(picture)), part.lastIndexOf("<h3", part.indexOf(picture)), 0);
    return `${part.slice(0, start)}<div class="keep">${part.slice(start)}</div>`;
  }).join("");
}

function page(file) {
  const source = readFileSync(`docs/${file}`, "utf8");
  const title = /^# (.+)$/m.exec(source)[1].trim();
  const body = marked.parse(source.replace(/^# .+$/m, ""))
    // The anchor moves into its heading. Otherwise a page break could part them.
    .replace(/(?:<p>)?<a id="(\w+)"><\/a>(?:<\/p>)?\s*<h2>/g, '<h2 id="$1">')
    .replace(/(<h2>সূচি<\/h2>\s*)<ul>/, '$1<ul class="contents">')
    .replace(/<br clear="both">/g, '<div class="clear"></div>')
    .replace(/<p>\s*((?:<img [^>]+>\s*){2,})<\/p>/g, '<p class="row">$1</p>')
    .replace(/<img src="([^"]+\.svg)"[^>]*alt="([^"]*)"[^>]*>/g, (_, path, alt) => drawing(path, alt))
    .replace(/<img ([^>]*)align="right"([^>]*)>/g, '<img class="right" $1$2>')
    .replace(/<img src=/g, '<img class="alone" src=')
    .replace(/<th>আপনার উত্তর<\/th>/g, '<th class="answer">আপনার উত্তর</th>');
  return { title, html: `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${escape(title)} - Birds of Village</title><base href="${pathToFileURL(resolve("docs")).href}/"><style>${css(title)}</style></head>
<body><header>${readFileSync("public/favicon.svg", "utf8")}<div><h1>${title}</h1><p>Birds of Village, সংস্করণ ${version}</p></div></header>${keepTogether(body)}</body></html>` };
}

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
mkdirSync("docs/pdf", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: process.env.CHROME_PATH ? ["--no-sandbox"] : [] });
try {
  const tab = await browser.newPage();
  const missing = [];
  tab.on("requestfailed", (request) => missing.push(request.url()));
  for (const file of readdirSync("docs").filter((name) => /^\d\d-.+\.md$/.test(name)).sort()) {
    const { html } = page(file);
    const name = file.replace(/\.md$/, "");
    writeFileSync(`${WORK}/${name}.html`, html);
    await tab.goto(pathToFileURL(resolve(`${WORK}/${name}.html`)).href, { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready);
    const target = name === "00-start-here" ? "START-HERE.pdf" : `docs/pdf/${name}.pdf`;
    await tab.pdf({ path: target, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
    console.log(target);
  }
  if (missing.length) throw new Error(`Pictures not found: ${missing.join(", ")}`);
} finally {
  await browser.close();
}
