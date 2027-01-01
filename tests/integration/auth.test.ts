import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DAY_MS } from "~/core/dates";
import type { Db } from "~/server/db.server";
import { hashPassword, verifyPassword } from "~/server/crypto.server";
import { isSameSite } from "~/server/http.server";
import * as auth from "~/server/services/auth.server";
import { makeApp, type TestApp, testDatabase } from "./helpers";

const TOKEN = "a-long-setup-token-for-tests";
const PASSWORD = "correct horse 42";
let db: Db;
let app: TestApp;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await testDatabase());
  app = makeApp(db, { env: { ADMIN_SETUP_TOKEN: TOKEN } });
});
afterAll(() => close());

const visit = (cookie = "") => new Request("https://shop.test/admin", { headers: { ...(cookie ? { Cookie: cookie } : {}), "User-Agent": "test" } });
const cookieOf = (setCookie: string) => setCookie.split(";")[0]!;
const owner = { name: "মালিক", email: "owner@example.com", password: PASSWORD };

describe("passwords", () => {
  it("are salted, slow and checked correctly", async () => {
    const [a, b] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^pbkdf2-sha256\$100000\$/);
    expect(await verifyPassword(PASSWORD, a)).toBe(true);
    expect(await verifyPassword(`${PASSWORD} `, a)).toBe(false);
    expect(await verifyPassword(PASSWORD, "plain-text")).toBe(false);
  });
});

describe("first owner", () => {
  it("cannot be created without a long enough token on the server", async () => {
    expect(await auth.setupState(makeApp(db))).toBe("needs_token");
    expect(await auth.setupState(makeApp(db, { env: { ADMIN_SETUP_TOKEN: "short" } }))).toBe("needs_token");
    expect(await auth.createFirstOwner(makeApp(db, { env: { ADMIN_SETUP_TOKEN: "" } }), { ...owner, token: "" })).toBeNull();
    // The sample from .env.example is public knowledge, so a real website refuses it.
    const sample = /^ADMIN_SETUP_TOKEN=(.+)$/m.exec(readFileSync(".env.example", "utf8"))![1]!;
    const careless = makeApp(db, { env: { ADMIN_SETUP_TOKEN: sample } });
    expect(await auth.setupState(careless)).toBe("needs_token");
    expect(await auth.createFirstOwner(careless, { ...owner, token: sample })).toBeNull();
    expect(await auth.setupState({ ...careless, origin: "http://localhost:5173" })).toBe("ready");
    expect(await auth.setupState(app)).toBe("ready");
  });
  it("needs the right token and can happen only once, even at the same instant", async () => {
    expect(await auth.createFirstOwner(app, { ...owner, token: "wrong-token-wrong-token" })).toBeNull();
    const results = await Promise.all([0, 1, 2].map((i) => auth.createFirstOwner(makeApp(db, { env: app.env }), { ...owner, email: `owner${i}@example.com`, token: TOKEN })));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await db.count("SELECT COUNT(*) AS n FROM admin_users")).toBe(1);
    expect(await auth.setupState(app)).toBe("done");
    await db.run("UPDATE admin_users SET email = ?", owner.email);
  });
});

describe("signing in", () => {
  it("accepts the right password and gives a protected cookie", async () => {
    const result = await auth.login(app, owner.email, PASSWORD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const setCookie = await auth.startSession(app, visit(), result.user.id);
    expect(setCookie).toMatch(/^__Host-bov_admin=[a-f0-9]{64}; Path=\/; Max-Age=\d+; SameSite=Lax; HttpOnly; Secure$/);
    const session = await auth.readSession(app, visit(cookieOf(setCookie)));
    expect(session?.user).toMatchObject({ email: owner.email, role: "owner" });
    const stored = await db.first<{ token_hash: string }>("SELECT token_hash FROM admin_sessions");
    expect(setCookie).not.toContain(stored!.token_hash);
  });

  it("answers the same way for a wrong password and an unknown email", async () => {
    const quiet = makeApp(db, { ip: "192.0.2.1" });
    expect(await auth.login(quiet, owner.email, "wrong password")).toEqual({ ok: false, reason: "wrong" });
    expect(await auth.login(quiet, "nobody@example.com", "wrong password")).toEqual({ ok: false, reason: "wrong" });
  });

  it("locks after repeated failures without locking the owner out everywhere", async () => {
    const attacker = makeApp(db, { ip: "192.0.2.50" });
    for (let i = 0; i < 5; i += 1) await auth.login(attacker, owner.email, `guess ${i}`);
    expect(await auth.login(attacker, owner.email, PASSWORD)).toEqual({ ok: false, reason: "locked" });
    expect((await auth.login(makeApp(db, { ip: "198.51.100.77" }), owner.email, PASSWORD)).ok).toBe(true);
  });

  it("ends sessions on time, when idle, on sign-out and when the account is switched off", async () => {
    const user = (await db.first<{ id: number }>("SELECT id FROM admin_users"))!;
    const start = async () => cookieOf(await auth.startSession(app, visit(), user.id));
    const at = (ms: number) => makeApp(db, { now: app.now + ms });

    const idle = await start();
    expect(await auth.readSession(at(4 * DAY_MS), visit(idle))).toBeNull();
    const active = await start();
    for (let day = 2; day <= 12; day += 2) expect(await auth.readSession(at(day * DAY_MS), visit(active))).not.toBeNull();
    expect(await auth.readSession(at(14 * DAY_MS + 1), visit(active))).toBeNull();

    const out = await start();
    await auth.endSession(app, visit(out));
    expect(await auth.readSession(app, visit(out))).toBeNull();
    expect(await auth.readSession(app, visit("__Host-bov_admin=' OR 1=1"))).toBeNull();
    expect(await auth.readSession(app, visit(`bov_admin=${out.split("=")[1]}`))).toBeNull();
  });
});

describe("team rules", () => {
  it("never leaves the shop without an owner, and switching someone off signs them out", async () => {
    const me = (await db.first<{ id: number }>("SELECT id FROM admin_users WHERE role = 'owner'"))!;
    const actor = { id: me.id, name: "মালিক", email: owner.email, role: "owner" as const };
    expect(await auth.updateTeamMember(app, actor, { id: me.id, role: "staff", isActive: true })).toBe("last_owner");
    expect(await auth.updateTeamMember(app, actor, { id: me.id, role: "owner", isActive: false })).toBe("last_owner");

    expect(await auth.addTeamMember(app, actor, { email: "staff@example.com", name: "কর্মী", role: "staff", password: "another pass 77" })).toBe(true);
    expect(await auth.addTeamMember(app, actor, { email: "STAFF@example.com", name: "নকল", role: "staff", password: "another pass 77" })).toBe(false);
    const login = await auth.login(makeApp(db, { ip: "192.0.2.90" }), "staff@example.com", "another pass 77");
    expect(login.ok).toBe(true);
    if (!login.ok) return;
    const cookie = cookieOf(await auth.startSession(app, visit(), login.user.id));
    expect(await auth.updateTeamMember(app, actor, { id: login.user.id, role: "staff", isActive: false })).toBe("ok");
    expect(await auth.readSession(app, visit(cookie))).toBeNull();
    expect((await auth.login(makeApp(db, { ip: "192.0.2.91" }), "staff@example.com", "another pass 77")).ok).toBe(false);
  });

  it("changing a password signs out other browsers but not this one", async () => {
    const user = (await db.first<{ id: number }>("SELECT id FROM admin_users WHERE role = 'owner'"))!;
    const [here, there] = [cookieOf(await auth.startSession(app, visit(), user.id)), cookieOf(await auth.startSession(app, visit(), user.id))];
    const session = (await auth.readSession(app, visit(here)))!;
    expect(await auth.changeOwnPassword(app, session, "not it", "brand new pass 9")).toBe(false);
    expect(await auth.changeOwnPassword(app, session, PASSWORD, "brand new pass 9")).toBe(true);
    expect(await auth.readSession(app, visit(here))).not.toBeNull();
    expect(await auth.readSession(app, visit(there))).toBeNull();
  });
});

describe("recovery", () => {
  it("needs a fresh token: the one used for setup no longer works", async () => {
    const input = { email: owner.email, password: "recovered pass 5" };
    expect(await auth.recoverOwner(makeApp(db, { env: { ADMIN_SETUP_TOKEN: TOKEN }, ip: "192.0.2.120" }), { ...input, token: TOKEN })).toBeNull();
    const next = "a-second-token-made-by-the-owner";
    const later = makeApp(db, { env: { ADMIN_SETUP_TOKEN: next }, ip: "192.0.2.121" });
    expect(await auth.recoverOwner(later, { ...input, email: "staff@example.com", token: next })).toBeNull();
    expect(await auth.recoverOwner(later, { ...input, token: next })).not.toBeNull();
    expect(await auth.recoverOwner(later, { ...input, token: next })).toBeNull();
    expect((await auth.login(makeApp(db, { ip: "192.0.2.122" }), owner.email, "recovered pass 5")).ok).toBe(true);
  });
});

describe("cross-site requests", () => {
  const post = (headers: Record<string, string>) => new Request("https://shop.test/admin/products", { method: "POST", headers });
  it("only accepts changes that start on this site", () => {
    expect(isSameSite(post({ Origin: "https://shop.test" }))).toBe(true);
    expect(isSameSite(post({ Origin: "https://evil.test" }))).toBe(false);
    expect(isSameSite(post({ Origin: "https://shop.test.evil.test" }))).toBe(false);
    expect(isSameSite(post({ Origin: "null" }))).toBe(false);
    expect(isSameSite(post({}))).toBe(false);
    expect(isSameSite(post({ "Sec-Fetch-Site": "cross-site" }))).toBe(false);
    expect(isSameSite(new Request("https://shop.test/"))).toBe(true);
  });
});
