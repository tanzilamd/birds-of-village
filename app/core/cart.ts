/**
 * The cart lives in a small cookie, so it works before JavaScript loads and needs no account.
 * It stores only what the customer chose and the price they last saw.
 * Prices in the cookie are never trusted. They exist only to say "this price has changed".
 */
export interface CartLine {
  variantId: number;
  qty: number;
  seenPrice: number;
}

export const CART_COOKIE = "bov_cart";
export const MAX_CART_LINES = 30;
export const MAX_LINE_QTY = 99;

export function parseCart(raw: string | null | undefined): CartLine[] {
  if (!raw) return [];
  const lines = new Map<number, CartLine>();
  for (const part of raw.split("_").slice(0, MAX_CART_LINES)) {
    const match = /^(\d{1,9})\.(\d{1,3})\.(\d{1,8})$/.exec(part);
    if (!match) continue;
    const variantId = Number(match[1]);
    const qty = Math.min(Number(match[2]), MAX_LINE_QTY);
    if (variantId > 0 && qty > 0) lines.set(variantId, { variantId, qty, seenPrice: Number(match[3]) });
  }
  return [...lines.values()];
}

export const serializeCart = (lines: CartLine[]): string =>
  lines
    .filter((line) => line.qty > 0)
    .slice(0, MAX_CART_LINES)
    .map((line) => `${line.variantId}.${Math.min(line.qty, MAX_LINE_QTY)}.${line.seenPrice}`)
    .join("_");

export const cartCount = (lines: CartLine[]): number => lines.reduce((sum, line) => sum + line.qty, 0);

export function upsertLine(lines: CartLine[], line: CartLine): CartLine[] {
  const rest = lines.filter((item) => item.variantId !== line.variantId);
  return line.qty > 0 ? [...rest, line] : rest;
}
