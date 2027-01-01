import { DAY_MS } from "~/core/dates";
import type { Role } from "~/core/permissions";
import type { AdminSession, AdminUser, App } from "../context.server";
import { hashPassword, randomToken, secretsMatch, sha256, verifyPassword } from "../crypto.server";
import { makeCookie, readCookie, secureName } from "../http.server";
import { audit, auditStatement } from "./audit.server";
import { clearLimit, withinLimit } from "./rate-limit.server";

const COOKIE = "bov_admin";
/** A signed-in browser stays signed in for 14 days, or until it has been unused for 3 days. */
const SESSION_MS = 14 * DAY_MS;
const IDLE_MS = 3 * DAY_MS;
const TOUCH_MS = 5 * 60 * 1000;
const QUARTER_HOUR = 15 * 60;

/** Checked when the email is unknown, so a wrong email takes as long as a wrong password. */
const DUMMY_HASH = "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

interface UserRow {
  id: number;
  email: string;
  name: string;
  role: Role;
  password_hash: string;
  is_active: number;
}

const publicUser = (row: Pick<UserRow, "id" | "email" | "name" | "role">): AdminUser => ({ id: row.id, email: row.email, name: row.name, role: row.role });

// --- Sessions ---------------------------------------------------------------

export async function startSession(app: App, request: Request, userId: number): Promise<string> {
  const token = randomToken();
  await app.db.batch([
    app.db.stmt(
      "INSERT INTO admin_sessions (token_hash, user_id, user_agent, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
      await sha256(token), userId, (request.headers.get("User-Agent") ?? "").slice(0, 200), app.now, app.now, app.now + SESSION_MS,
    ),
    app.db.stmt("UPDATE admin_users SET last_login_at = ? WHERE id = ?", app.now, userId),
  ]);
  return makeCookie(request, secureName(request, COOKIE), token, { maxAge: SESSION_MS / 1000 });
}

export async function readSession(app: App, request: Request): Promise<AdminSession | null> {
  const token = readCookie(request, secureName(request, COOKIE));
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const row = await app.db.first<UserRow & { last_seen_at: number }>(
    `SELECT u.id, u.email, u.name, u.role, s.last_seen_at FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND s.last_seen_at > ? AND u.is_active = 1`,
    tokenHash, app.now, app.now - IDLE_MS,
  );
  if (!row) return null;
  if (app.now - row.last_seen_at > TOUCH_MS) await app.db.run("UPDATE admin_sessions SET last_seen_at = ? WHERE token_hash = ?", app.now, tokenHash);
  return { user: publicUser(row), tokenHash };
}

export async function endSession(app: App, request: Request): Promise<string> {
  const name = secureName(request, COOKIE);
  const token = readCookie(request, name);
  if (token) await app.db.run("DELETE FROM admin_sessions WHERE token_hash = ?", await sha256(token));
  return makeCookie(request, name, "", { maxAge: 0 });
}

export const hasAdminCookie = (request: Request): boolean => Boolean(readCookie(request, secureName(request, COOKIE)));

// --- Sign in ----------------------------------------------------------------

export type LoginResult = { ok: true; user: AdminUser } | { ok: false; reason: "wrong" | "locked" };

export async function login(app: App, email: string, password: string): Promise<LoginResult> {
  const pair = `${email}|${app.ip}`;
  const allowed = await Promise.all([
    withinLimit(app, { name: "login-ip", key: app.ip, max: 20, windowSeconds: QUARTER_HOUR }),
    withinLimit(app, { name: "login-pair", key: pair, max: 5, windowSeconds: QUARTER_HOUR }),
    withinLimit(app, { name: "login-email", key: email, max: 30, windowSeconds: 3600 }),
  ]);
  if (allowed.includes(false)) return { ok: false, reason: "locked" };

  const row = await app.db.first<UserRow>("SELECT * FROM admin_users WHERE email = ?", email);
  const valid = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !row.is_active || !valid) {
    await audit(app, null, { action: "login.failed", entityType: "admin", summary: email });
    return { ok: false, reason: "wrong" };
  }
  await clearLimit(app, "login-pair", pair);
  await audit(app, publicUser(row), { action: "login", entityType: "admin", entityId: row.id });
  return { ok: true, user: publicUser(row) };
}

// --- First owner and recovery -------------------------------------------------

const MIN_TOKEN_LENGTH = 16;
const USED_TOKEN_KEY = "used_setup_token";
/** The value printed in .env.example. Everyone can read it, so it only works on the developer's own computer. */
const SAMPLE_TOKEN = "change-me-to-a-long-random-text";

/** The secret, or nothing when it is missing, too short or the published sample. */
function setupToken(app: App): string | null {
  const token = app.env.ADMIN_SETUP_TOKEN ?? "";
  if (token.length < MIN_TOKEN_LENGTH) return null;
  return token === SAMPLE_TOKEN && !["localhost", "127.0.0.1"].includes(new URL(app.origin).hostname) ? null : token;
}

export type SetupState = "needs_token" | "ready" | "done";

export async function setupState(app: App): Promise<SetupState> {
  if (await app.db.first("SELECT 1 FROM admin_users WHERE role = 'owner' LIMIT 1")) return "done";
  return setupToken(app) ? "ready" : "needs_token";
}

/** A token works once. After setup or recovery the same value is refused, so a forgotten secret is harmless. */
async function tokenAccepted(app: App, given: string): Promise<boolean> {
  const expected = setupToken(app);
  if (!expected) return false;
  if (!(await withinLimit(app, { name: "setup", key: app.ip, max: 10, windowSeconds: 3600 }))) return false;
  if (!(await secretsMatch(given, expected))) return false;
  const used = await app.db.first<{ value: string }>("SELECT value FROM meta WHERE key = ?", USED_TOKEN_KEY);
  return used?.value !== (await sha256(expected));
}

const markTokenUsed = async (app: App) =>
  app.db.stmt("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", USED_TOKEN_KEY, await sha256(app.env.ADMIN_SETUP_TOKEN ?? ""));

export async function createFirstOwner(app: App, input: { token: string; name: string; email: string; password: string }): Promise<AdminUser | null> {
  if (!(await tokenAccepted(app, input.token))) return null;
  const hash = await hashPassword(input.password);
  // The WHERE clause makes this a no-op when an owner exists, even if two people submit at once.
  const row = await app.db.first<UserRow>(
    `INSERT INTO admin_users (email, name, password_hash, role, created_at) SELECT ?, ?, ?, 'owner', ? WHERE NOT EXISTS (SELECT 1 FROM admin_users WHERE role = 'owner') RETURNING *`,
    input.email, input.name, hash, app.now,
  );
  if (!row) return null;
  const user = publicUser(row);
  await app.db.batch([await markTokenUsed(app), auditStatement(app, user, { action: "setup", entityType: "admin", entityId: user.id, summary: "প্রথম মালিক অ্যাকাউন্ট" })]);
  return user;
}

export async function recoverOwner(app: App, input: { token: string; email: string; password: string }): Promise<AdminUser | null> {
  if (!(await tokenAccepted(app, input.token))) return null;
  const row = await app.db.first<UserRow>("SELECT * FROM admin_users WHERE email = ? AND role = 'owner'", input.email);
  if (!row) return null;
  await app.db.batch([
    app.db.stmt("UPDATE admin_users SET password_hash = ?, is_active = 1 WHERE id = ?", await hashPassword(input.password), row.id),
    app.db.stmt("DELETE FROM admin_sessions WHERE user_id = ?", row.id),
    await markTokenUsed(app),
    auditStatement(app, publicUser(row), { action: "password.recovered", entityType: "admin", entityId: row.id }),
  ]);
  return publicUser(row);
}

// --- Own account ----------------------------------------------------------------

export async function changeOwnPassword(app: App, session: AdminSession, current: string, next: string): Promise<boolean> {
  if (!(await withinLimit(app, { name: "password", key: String(session.user.id), max: 10, windowSeconds: 3600 }))) return false;
  const row = await app.db.first<UserRow>("SELECT * FROM admin_users WHERE id = ?", session.user.id);
  if (!row || !(await verifyPassword(current, row.password_hash))) return false;
  await app.db.batch([
    app.db.stmt("UPDATE admin_users SET password_hash = ? WHERE id = ?", await hashPassword(next), row.id),
    app.db.stmt("DELETE FROM admin_sessions WHERE user_id = ? AND token_hash <> ?", row.id, session.tokenHash),
    auditStatement(app, session.user, { action: "password.changed", entityType: "admin", entityId: row.id }),
  ]);
  return true;
}

export interface SessionRow {
  id: string;
  user_agent: string;
  created_at: number;
  last_seen_at: number;
  current: boolean;
}

export async function listOwnSessions(app: App, session: AdminSession): Promise<SessionRow[]> {
  const rows = await app.db.all<{ token_hash: string; user_agent: string; created_at: number; last_seen_at: number }>(
    "SELECT token_hash, user_agent, created_at, last_seen_at FROM admin_sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC",
    session.user.id, app.now,
  );
  return rows.map(({ token_hash, ...row }) => ({ ...row, id: token_hash.slice(0, 12), current: token_hash === session.tokenHash }));
}

export async function endOtherSessions(app: App, session: AdminSession): Promise<number> {
  const { changes } = await app.db.run("DELETE FROM admin_sessions WHERE user_id = ? AND token_hash <> ?", session.user.id, session.tokenHash);
  await audit(app, session.user, { action: "sessions.ended", entityType: "admin", entityId: session.user.id });
  return changes;
}

// --- Team -------------------------------------------------------------------------

export interface TeamRow {
  id: number;
  email: string;
  name: string;
  role: Role;
  is_active: number;
  created_at: number;
  last_login_at: number | null;
}

export const listTeam = (app: App) =>
  app.db.all<TeamRow>("SELECT id, email, name, role, is_active, created_at, last_login_at FROM admin_users ORDER BY is_active DESC, id");

export async function addTeamMember(app: App, actor: AdminUser, input: { email: string; name: string; role: Role; password: string }): Promise<boolean> {
  const { changes, lastId } = await app.db.run(
    "INSERT INTO admin_users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING",
    input.email, input.name, await hashPassword(input.password), input.role, app.now,
  );
  if (changes) await audit(app, actor, { action: "team.added", entityType: "admin", entityId: lastId, summary: `${input.name} (${input.role})` });
  return changes > 0;
}

/** Refuses to leave the shop without an active owner. */
export async function updateTeamMember(app: App, actor: AdminUser, input: { id: number; role: Role; isActive: boolean; password?: string }): Promise<"ok" | "last_owner" | "missing"> {
  const target = await app.db.first<UserRow>("SELECT * FROM admin_users WHERE id = ?", input.id);
  if (!target) return "missing";
  const losesOwner = target.role === "owner" && target.is_active === 1 && (input.role !== "owner" || !input.isActive);
  const { changes } = await app.db.run(
    `UPDATE admin_users SET role = ?, is_active = ? WHERE id = ? AND (? = 0 OR (SELECT COUNT(*) FROM admin_users WHERE role = 'owner' AND is_active = 1) > 1)`,
    input.role, input.isActive, input.id, losesOwner,
  );
  if (!changes) return "last_owner";
  const statements = [auditStatement(app, actor, { action: "team.updated", entityType: "admin", entityId: input.id, summary: `${target.name}: ${input.role}, ${input.isActive ? "চালু" : "বন্ধ"}` })];
  if (input.password) statements.push(app.db.stmt("UPDATE admin_users SET password_hash = ? WHERE id = ?", await hashPassword(input.password), input.id));
  if (!input.isActive || input.password || input.role !== target.role) statements.push(app.db.stmt("DELETE FROM admin_sessions WHERE user_id = ?", input.id));
  await app.db.batch(statements);
  return "ok";
}
