import type { D1Database, D1PreparedStatement, D1Result } from "@cloudflare/workers-types";

export type SqlValue = string | number | null | boolean | undefined;

const toSql = (value: SqlValue) => (value === undefined ? null : typeof value === "boolean" ? Number(value) : value);

/**
 * A thin, typed wrapper around D1. Every value goes through a bound parameter, so text from a form
 * can never become part of the SQL.
 */
export class Db {
  constructor(readonly d1: D1Database) {}

  stmt(sql: string, ...params: SqlValue[]): D1PreparedStatement {
    const statement = this.d1.prepare(sql);
    return params.length ? statement.bind(...params.map(toSql)) : statement;
  }

  async all<T>(sql: string, ...params: SqlValue[]): Promise<T[]> {
    return (await this.stmt(sql, ...params).all<T>()).results;
  }

  first<T>(sql: string, ...params: SqlValue[]): Promise<T | null> {
    return this.stmt(sql, ...params).first<T>();
  }

  async count(sql: string, ...params: SqlValue[]): Promise<number> {
    return (await this.first<{ n: number }>(sql, ...params))?.n ?? 0;
  }

  async run(sql: string, ...params: SqlValue[]): Promise<{ changes: number; lastId: number }> {
    const { meta } = await this.stmt(sql, ...params).run();
    return { changes: meta.changes, lastId: meta.last_row_id };
  }

  /** All statements succeed together or none do. A failed constraint undoes the whole list. */
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]> {
    return this.d1.batch(statements);
  }

  /** Builds an INSERT from an object. Table and column names come from code, never from a visitor. */
  insertStmt(table: string, values: Record<string, SqlValue>): D1PreparedStatement {
    const columns = Object.keys(values).map(identifier);
    return this.stmt(`INSERT INTO ${identifier(table)} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, ...Object.values(values));
  }

  updateStmt(table: string, key: Record<string, SqlValue>, values: Record<string, SqlValue>): D1PreparedStatement {
    const set = Object.keys(values).map((name) => `${identifier(name)} = ?`).join(", ");
    const where = Object.keys(key).map((name) => `${identifier(name)} = ?`).join(" AND ");
    return this.stmt(`UPDATE ${identifier(table)} SET ${set} WHERE ${where}`, ...Object.values(values), ...Object.values(key));
  }

  /** Several reads in one round trip, returned in order. */
  async readAll<T extends unknown[][]>(statements: D1PreparedStatement[]): Promise<T> {
    return (await this.d1.batch(statements)).map((result) => result.results) as T;
  }
}

function identifier(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Unsafe SQL identifier: ${name}`);
  return name;
}

/** "?, ?, ?" for an IN list. Callers must handle the empty list themselves. */
export const placeholders = (items: readonly unknown[]): string => items.map(() => "?").join(", ");

/** D1 allows 100 bound parameters per statement. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export const constraintFailed = (error: unknown, name: string): boolean =>
  error instanceof Error && /constraint/i.test(error.message) && error.message.includes(name);
