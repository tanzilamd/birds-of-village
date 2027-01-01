import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { createContext, type RouterContextProvider } from "react-router";
import type { Area, Role } from "~/core/permissions";
import { can } from "~/core/permissions";
import type { Db } from "./db.server";

/** Bindings, variables and secrets. Only DB is required. Everything marked optional can be missing. */
export interface Env {
  DB: D1Database;
  MEDIA?: R2Bucket;
  APP_ENV?: string;
  ADMIN_SETUP_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  YOUTUBE_API_KEY?: string;
}

/** Everything a service may need about the current request. Tests build this by hand. */
export interface App {
  env: Env;
  db: Db;
  /** Site address without a trailing slash, for example https://birdsofvillage.com */
  origin: string;
  /** Visitor address as reported by Cloudflare. Used for rate limits and the admin audit log only. */
  ip: string;
  now: number;
  /** Lets work such as notifications finish after the response has been sent. */
  later: (work: Promise<unknown>) => void;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface AdminSession {
  user: AdminUser;
  tokenHash: string;
}

export const appContext = createContext<App>();
export const adminContext = createContext<AdminSession>();
export const nonceContext = createContext<string>("");

export type RequestContext = Readonly<RouterContextProvider>;
export const getApp = (context: RequestContext): App => context.get(appContext);
export const getAdmin = (context: RequestContext): AdminUser => context.get(adminContext).user;

/**
 * Route middleware for admin pages. The admin layout has already proved who the user is.
 * This proves the user's role may open the area.
 */
export const requireArea =
  (area: Area) =>
  ({ context }: { context: RequestContext }) => {
    if (!can(getAdmin(context).role, area)) throw new Response("এই অংশ দেখার অনুমতি আপনার নেই।", { status: 403 });
  };
