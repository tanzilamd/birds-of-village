import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const FILES = ["README.md", "AGENTS.md", "CLAUDE.md", "templates/README.md", ...readdirSync("docs").filter((name) => name.endsWith(".md")).map((name) => `docs/${name}`)];
const read = (file: string) => readFileSync(file, "utf8");

describe("the manuals", () => {
  it("only point at files, chapters and pictures that exist", () => {
    const broken: string[] = [];
    for (const file of FILES) {
      const prose = read(file).replace(/```[\s\S]*?```|`[^`\n]*`/g, "");
      for (const [, link, source] of prose.matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)) {
        const target = (link ?? source)!;
        if (/^(https?|mailto):/.test(target)) continue;
        const [path, chapter] = target.split("#");
        const address = path ? join(dirname(file), path) : file;
        if (!existsSync(address)) broken.push(`${file}: ${target}`);
        else if (chapter && !read(address).includes(`id="${chapter}"`)) broken.push(`${file}: ${target} (no such chapter)`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("only mention commands that exist", () => {
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const missing = FILES.flatMap((file) => [...read(file).matchAll(/npm run ([\w:]+)/g)].filter(([, name]) => !scripts[name!]).map(([, name]) => `${file}: ${name}`));
    expect(missing).toEqual([]);
  });

  it("list every table and every secret", () => {
    const manual = read("docs/04-technical-manual.md");
    const tables = [...read("migrations/0001_schema.sql").matchAll(/^CREATE TABLE (\w+)/gm)].map(([, name]) => name!);
    expect(tables.length).toBeGreaterThan(30);
    expect(tables.filter((name) => !manual.includes(`\`${name}\``))).toEqual([]);
    const secrets = [...read(".env.example").matchAll(/^([A-Z_]+)=/gm)].map(([, name]) => name!);
    expect(secrets.filter((name) => !read("docs/03-cloudflare-manual.md").includes(name))).toEqual([]);
  });
});
