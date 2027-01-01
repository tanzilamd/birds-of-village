import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "~/server/db.server";
import { migrate, MIGRATIONS, splitSql } from "~/server/migrate.server";
import { emptyDatabase } from "./helpers";

describe("splitSql", () => {
  it("respects quotes, escaped quotes and comments", () => {
    const sql = "-- note; not a statement\nINSERT INTO a VALUES ('x; y', 'it''s; ok');\n/* b; c */ SELECT \"q;r\";\nSELECT 3";
    expect(splitSql(sql)).toEqual(["INSERT INTO a VALUES ('x; y', 'it''s; ok')", 'SELECT "q;r"', "SELECT 3"]);
  });
});

describe("migrations", () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeAll(async () => ({ db, close } = await emptyDatabase()));
  afterAll(() => close());

  it("builds the whole database from nothing, once, even with several first visitors", async () => {
    const results = await Promise.all([migrate(db), migrate(db), migrate(db)]);
    expect(results.flat().sort()).toEqual(MIGRATIONS.map((migration) => migration.name));
    expect(await db.count("SELECT COUNT(*) AS n FROM d1_migrations")).toBe(MIGRATIONS.length);
    expect(await migrate(db)).toEqual([]);
  });

  it("passes SQLite's own integrity checks", async () => {
    expect(await db.all("PRAGMA foreign_key_check")).toEqual([]);
    expect(await db.first("PRAGMA quick_check")).toEqual({ quick_check: "ok" });
  });

  it("undoes a broken migration completely", async () => {
    const broken = { name: "9999_broken.sql", sql: "CREATE TABLE half_done (id INTEGER); INSERT INTO missing_table VALUES (1);" };
    await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toThrow();
    expect(await db.count("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'half_done'")).toBe(0);
    expect(await db.count("SELECT COUNT(*) AS n FROM d1_migrations WHERE name = ?", broken.name)).toBe(0);
  });
});
