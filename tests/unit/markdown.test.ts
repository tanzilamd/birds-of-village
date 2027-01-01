import { describe, expect, it } from "vitest";
import { embeddedProducts, markdownText, parseInline, parseMarkdown, readingMinutes, safeHref } from "~/core/markdown";

describe("markdown", () => {
  it("parses the blocks the editor offers", () => {
    const blocks = parseMarkdown("## শিরোনাম\n\nপ্রথম **মোটা** *বাঁকা* লেখা\n\n- এক\n- দুই\n\n1. ক\n2. খ\n\n---\n\n> [!warning]\n> সাবধান\n\n| ক | খ |\n|---|---|\n| ১ | ২ |\n\n![খাঁচা](/media/r/abc-800.webp)\n@[video](https://youtu.be/hpq7mheBdqk)\n@[product](seed-mix)");
    expect(blocks.map((block) => block.t)).toEqual(["h", "p", "ul", "ol", "hr", "note", "table", "img", "video", "product"]);
    expect(blocks[0]).toMatchObject({ level: 2, id: "section-1" });
    expect(embeddedProducts(blocks)).toEqual(["seed-mix"]);
  });
  it("never lets HTML or scripts through", () => {
    const [block] = parseMarkdown('<img src=x onerror="alert(1)"><script>alert(1)</script>');
    expect(block).toEqual({ t: "p", c: [{ t: "text", v: '<img src=x onerror="alert(1)"><script>alert(1)</script>' }] });
  });
  it.each(["javascript:alert(1)", "JaVaScRiPt:alert(1)", " data:text/html,x", "//evil.com", "/\\evil.com", "vbscript:x", "https://a.com/\"onclick=x"])("refuses the link %s", (href) => {
    expect(safeHref(href)).toBeNull();
    expect(parseInline(`[x](${href})`).some((node) => node.t === "a")).toBe(false);
  });
  it.each(["/shop", "https://example.com/a?b=1", "tel:01712345678", "mailto:a@b.co", "#section-2"])("keeps the link %s", (href) => {
    expect(parseInline(`[x](${href})`)).toEqual([{ t: "a", href, c: [{ t: "text", v: "x" }] }]);
  });
  it("only shows images from this site", () => {
    expect(parseMarkdown("![x](https://evil.com/track.png)")).toEqual([]);
    expect(parseMarkdown("![x](/media/../admin)")).toEqual([]);
  });
  it("survives hostile nesting and unclosed marks quickly", () => {
    const start = Date.now();
    parseMarkdown(`${">".repeat(500)} x\n${"**".repeat(2000)}\n${"[".repeat(2000)}`);
    parseInline("*a ".repeat(3000));
    expect(Date.now() - start).toBeLessThan(1500);
  });
  it("gives plain text and a reading time", () => {
    expect(markdownText("## ক\n\n**খ** [গ](/shop)")).toBe("ক খ গ");
    expect(readingMinutes("শব্দ ".repeat(540))).toBe(3);
  });
});
