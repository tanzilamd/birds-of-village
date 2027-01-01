import { CART_COOKIE, parseCart, serializeCart, type CartLine } from "~/core/cart";

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

const isSecure = (request: Request): boolean => new URL(request.url).protocol === "https:";

interface CookieOptions {
  maxAge: number;
  httpOnly?: boolean;
  sameSite?: "Lax" | "Strict";
}

export function makeCookie(request: Request, name: string, value: string, options: CookieOptions): string {
  const parts = [`${name}=${value}`, "Path=/", `Max-Age=${options.maxAge}`, `SameSite=${options.sameSite ?? "Lax"}`];
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (isSecure(request)) parts.push("Secure");
  return parts.join("; ");
}

/** On HTTPS the __Host- prefix stops any other subdomain from setting or reading the cookie. */
export const secureName = (request: Request, name: string): string => (isSecure(request) ? `__Host-${name}` : name);

const DAY = 86_400;

export const readCart = (request: Request): CartLine[] => parseCart(readCookie(request, CART_COOKIE));

/** Readable by the page's own script so the cart badge works on cached pages. It holds nothing private. */
export const cartCookie = (request: Request, lines: CartLine[]): string => {
  const value = serializeCart(lines);
  return makeCookie(request, CART_COOKIE, value, { maxAge: value ? 30 * DAY : 0, httpOnly: false });
};

/**
 * Cross-site request forgery check. Browsers always say where a form came from, so any change that
 * did not start on this site is refused.
 */
export function isSameSite(request: Request): boolean {
  if (request.method === "GET" || request.method === "HEAD") return true;
  const origin = request.headers.get("Origin");
  if (origin && origin !== "null") {
    try {
      return new URL(origin).host === new URL(request.url).host;
    } catch {
      return false;
    }
  }
  const site = request.headers.get("Sec-Fetch-Site");
  return site === "same-origin";
}

export function applySecurityHeaders(headers: Headers, options: { nonce: string; secure: boolean; isHtml: boolean }): void {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (options.secure) headers.set("Strict-Transport-Security", "max-age=31536000");
  if (!options.isHtml) return;
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      `script-src 'self' 'nonce-${options.nonce}'`,
      // React writes small inline style attributes, for example the width of a progress bar.
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://i.ytimg.com",
      "font-src 'self'",
      "connect-src 'self'",
      "frame-src https://www.youtube-nocookie.com",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ].join("; "),
  );
}

export const csvFile = (csv: string, name: string): Response =>
  new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
