import type { D1PreparedStatement } from "@cloudflare/workers-types";
import type { AdminUser, App } from "../context.server";

export interface AuditEntry {
  action: string;
  entityType?: string;
  entityId?: string | number;
  summary?: string;
}

/** Returned as a statement so it can join the same transaction as the change it describes. */
export function auditStatement(app: App, user: AdminUser | null, entry: AuditEntry): D1PreparedStatement {
  return app.db.stmt(
    `INSERT INTO audit_logs (user_id, user_name, action, entity_type, entity_id, summary, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    user?.id ?? null, user?.name ?? "", entry.action, entry.entityType ?? "", String(entry.entityId ?? ""), (entry.summary ?? "").slice(0, 500), app.ip, app.now,
  );
}

export const audit = (app: App, user: AdminUser | null, entry: AuditEntry) => auditStatement(app, user, entry).run();

export interface AuditRow {
  id: number;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  ip: string;
  created_at: number;
}

export async function listAudit(app: App, page: number, pageSize = 50): Promise<{ rows: AuditRow[]; total: number }> {
  const [rows, totals] = await app.db.readAll<[AuditRow[], Array<{ n: number }>]>([
    app.db.stmt("SELECT id, user_name, action, entity_type, entity_id, summary, ip, created_at FROM audit_logs ORDER BY id DESC LIMIT ? OFFSET ?", pageSize, (page - 1) * pageSize),
    app.db.stmt("SELECT COUNT(*) AS n FROM audit_logs"),
  ]);
  return { rows, total: totals[0]?.n ?? 0 };
}
