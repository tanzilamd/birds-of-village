import { DAY_MS, fromDateInput } from "./dates";
import { isOrderStatus, isPaymentStatus, type OrderStatus, type PaymentStatus } from "./order-status";

export interface OrderSearch {
  status: OrderStatus | "open" | null;
  payment: PaymentStatus | null;
  query: string;
  from: number | null;
  /** Exclusive: the end date itself is included in the list. */
  to: number | null;
}

/** Reads the filters of the order list from its address. The list and the CSV download share this. */
export function readOrderSearch(params: URLSearchParams): OrderSearch {
  const status = params.get("status");
  const payment = params.get("payment");
  const to = fromDateInput(params.get("to"));
  return {
    status: status === "open" || isOrderStatus(status) ? status : null,
    payment: isPaymentStatus(payment) ? payment : null,
    query: (params.get("q") ?? "").slice(0, 80),
    from: fromDateInput(params.get("from")),
    to: to === null ? null : to + DAY_MS,
  };
}
