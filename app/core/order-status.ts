import type { Lang } from "./lang";

export const ORDER_STATUSES = ["new", "pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const isOrderStatus = (value: unknown): value is OrderStatus => ORDER_STATUSES.includes(value as OrderStatus);

export const PAYMENT_STATUSES = ["unpaid", "submitted", "paid", "rejected", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const isPaymentStatus = (value: unknown): value is PaymentStatus => PAYMENT_STATUSES.includes(value as PaymentStatus);

/**
 * The only moves the server accepts.
 *   new -> pending / confirmed -> processing -> shipped -> delivered
 * Cancelling is possible until the parcel leaves. After that a parcel can only come back as returned.
 */
export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ["confirmed", "pending", "cancelled"],
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

export const canMove = (from: OrderStatus, to: OrderStatus): boolean => TRANSITIONS[from].includes(to);

/** The step the owner most likely wants next, offered as the main button. */
export const nextStep = (from: OrderStatus): OrderStatus | null => {
  const [first] = TRANSITIONS[from];
  return first && first !== "cancelled" && first !== "returned" ? first : null;
};

export const isOpen = (status: OrderStatus): boolean => !["delivered", "cancelled", "returned"].includes(status);

export const STATUS_LABEL: Record<Lang, Record<OrderStatus, string>> = {
  bn: {
    new: "নতুন", pending: "অপেক্ষমাণ", confirmed: "নিশ্চিত", processing: "প্রস্তুত হচ্ছে",
    shipped: "পাঠানো হয়েছে", delivered: "ডেলিভারি সম্পন্ন", cancelled: "বাতিল", returned: "ফেরত এসেছে",
  },
  en: {
    new: "Received", pending: "On hold", confirmed: "Confirmed", processing: "Being packed",
    shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned",
  },
};

export const STATUS_ACTION_BN: Record<OrderStatus, string> = {
  new: "নতুন করুন", pending: "অপেক্ষায় রাখুন", confirmed: "অর্ডার নিশ্চিত করুন", processing: "প্রস্তুত করা শুরু করুন",
  shipped: "পাঠানো হয়েছে দিন", delivered: "ডেলিভারি সম্পন্ন দিন", cancelled: "অর্ডার বাতিল করুন", returned: "ফেরত এসেছে দিন",
};

export const PAYMENT_LABEL: Record<Lang, Record<PaymentStatus, string>> = {
  bn: { unpaid: "বাকি", submitted: "যাচাই বাকি", paid: "পরিশোধিত", rejected: "পেমেন্ট মেলেনি", refunded: "ফেরত দেওয়া হয়েছে" },
  en: { unpaid: "Not paid", submitted: "Awaiting verification", paid: "Paid", rejected: "Payment not matched", refunded: "Refunded" },
};
