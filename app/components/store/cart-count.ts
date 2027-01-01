import { useSyncExternalStore } from "react";
import { CART_COOKIE, cartCount, parseCart } from "~/core/cart";

/**
 * Public pages are shared between visitors, so the server cannot print a personal cart number on them.
 * The browser reads its own cart cookie instead.
 */
const EVENT = "bov:cart";
export const announceCart = () => window.dispatchEvent(new Event(EVENT));

const readCount = (): number => {
  const pair = document.cookie.split("; ").find((part) => part.startsWith(`${CART_COOKIE}=`));
  return pair ? cartCount(parseCart(pair.slice(CART_COOKIE.length + 1))) : 0;
};

const subscribe = (update: () => void) => {
  window.addEventListener(EVENT, update);
  window.addEventListener("focus", update);
  return () => {
    window.removeEventListener(EVENT, update);
    window.removeEventListener("focus", update);
  };
};

export const useCartCount = (): number => useSyncExternalStore(subscribe, readCount, () => 0);
