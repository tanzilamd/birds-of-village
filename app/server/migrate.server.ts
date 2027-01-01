import type { Db } from "./db.server";
import { refreshSearchText } from "./services/search.server";

/**
 * The Worker carries its own migrations and applies the missing ones on first use, so the owner never
 * needs a terminal. It uses the same bookkeeping table as `wrangler d1 migrations apply`, which means
 * either route can be used and neither repeats the other's work.
 */
const FILES = import.meta.glob("../../migrations/*.sql", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = Object.entries(FILES)
  .map(([path, sql]) => ({ name: path.split("/").pop()!, sql }))
  .sort((a, b) => a.name.localeCompare(b.name));

const BOOKKEEPING = `CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)`;

/** Splits a file into statements while respecting quotes and comments. */
export function splitSql(source: string): string[] {
  const statements: string[] = [];
  let current = "";
  let i = 0;
  while (i < source.length) {
    const char = source[i]!;
    const pair = source.slice(i, i + 2);
    if (pair === "--") {
      const end = source.indexOf("\n", i);
      i = end === -1 ? source.length : end;
    } else if (pair === "/*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
    } else if (char === "'" || char === '"') {
      let end = i + 1;
      while (end < source.length && !(source[end] === char && source[end + 1] !== char)) end += source[end] === char ? 2 : 1;
      current += source.slice(i, end + 1);
      i = end + 1;
    } else if (char === ";") {
      if (current.trim()) statements.push(current.trim());
      current = "";
      i += 1;
    } else {
      current += char;
      i += 1;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

async function appliedNames(db: Db): Promise<Set<string>> {
  try {
    return new Set((await db.all<{ name: string }>("SELECT name FROM d1_migrations")).map((row) => row.name));
  } catch (error) {
    if (error instanceof Error && /no such table/i.test(error.message)) return new Set();
    throw error;
  }
}

/** Applies pending migrations in order. Each file is one transaction. Returns the names applied. */
export async function migrate(db: Db, migrations: Migration[] = MIGRATIONS): Promise<string[]> {
  const done: string[] = [];
  let applied = await appliedNames(db);
  if (migrations.every((migration) => applied.has(migration.name))) return done;
  await db.run(BOOKKEEPING);
  for (const migration of migrations) {
    if (applied.has(migration.name)) continue;
    try {
      // The bookkeeping row goes first. If another request is applying the same file, its UNIQUE name
      // makes this whole transaction fail and nothing is applied twice.
      await db.batch([
        db.stmt("INSERT INTO d1_migrations (name) VALUES (?)", migration.name),
        ...splitSql(migration.sql).map((statement) => db.stmt(statement)),
      ]);
      done.push(migration.name);
    } catch (error) {
      applied = await appliedNames(db);
      if (!applied.has(migration.name)) throw error;
    }
  }
  return done;
}

/** Everything the code expects of the database: all migrations, then search texts in today's format. */
export async function prepareDatabase(db: Db): Promise<void> {
  await migrate(db);
  await refreshSearchText(db);
}

let ready: Promise<void> | null = null;

/** Runs once per Worker instance. A failure is not remembered, so the next request tries again. */
export function ensureSchema(db: Db): Promise<void> {
  ready ??= prepareDatabase(db).catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}
