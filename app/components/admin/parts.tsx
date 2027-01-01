import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, CircleCheck, Search, TriangleAlert } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { Form, Link, NavLink, useFetcher, useLocation, useSearchParams } from "react-router";
import { NestPot } from "~/components/art/birds";
import { useToast } from "~/components/toast";
import { Button, buttonClass, cx, inputClass, PageLinks, type PageLinksProps } from "~/components/ui";
import { formatNumber } from "~/core/digits";
import { type OrderStatus, PAYMENT_LABEL, type PaymentStatus, STATUS_LABEL } from "~/core/order-status";
import type { FieldErrors } from "~/core/validation";
import type { Outcome } from "~/server/outcome.server";

export function Feedback({ outcome }: { outcome: Outcome | undefined }) {
  if (!outcome) return null;
  const Icon = outcome.ok ? CircleCheck : TriangleAlert;
  return (
    <div role={outcome.ok ? "status" : "alert"} className={cx("pop-in mb-5 flex items-start gap-3 rounded-control px-4 py-3 font-semibold", outcome.ok ? "bg-leaf-100 text-leaf-900" : "bg-danger-soft text-danger")}>
      <Icon size={21} className="mt-0.5 shrink-0" aria-hidden /><span>{outcome.message}</span>
    </div>
  );
}

export function PageHead({ title, back, actions, children }: { title: ReactNode; back?: { to: string; label: string }; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5">
      {back && <Link to={back.to} className="mb-1 inline-flex items-center gap-1 py-1 text-[0.98rem] text-ink-soft hover:text-leaf-700"><ChevronLeft size={17} aria-hidden />{back.label}</Link>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.65rem] leading-snug font-semibold">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-1 max-w-3xl text-ink-soft">{children}</div>}
    </header>
  );
}

export function Panel({ title, text, actions, children, className, id }: { title?: ReactNode; text?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("rounded-tile border border-line bg-white p-4 sm:p-5", className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>{title && <h2 className="text-lg font-semibold">{title}</h2>}{text && <p className="text-[0.98rem] text-ink-soft">{text}</p>}</div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** A panel for things that are needed now and then. Closed until someone asks for it. */
export const FoldPanel = ({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) => (
  <details className="group rounded-tile border border-line bg-white px-4 sm:px-5" open={open}>
    <summary className="flex min-h-15 items-center justify-between gap-3 text-lg font-semibold">{title}<ChevronDown size={20} className="shrink-0 text-ink-soft transition-transform group-open:rotate-180" aria-hidden /></summary>
    <div className="pt-2 pb-5">{children}</div>
  </details>
);

export const Empty = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <div className="grid justify-items-center gap-2 px-4 py-12 text-center">
    <NestPot tone="leaf" className="w-24" />
    <p className="text-lg font-semibold">{title}</p>
    {text && <p className="max-w-md text-ink-soft">{text}</p>}
    {children && <div className="mt-2">{children}</div>}
  </div>
);

const pill = "inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.9rem] leading-6 font-semibold whitespace-nowrap";

const STATUS_TONE: Record<OrderStatus, string> = {
  new: "bg-millet-400 text-ink", pending: "bg-millet-100 text-[#6b4a05]", confirmed: "bg-[#dcecf8] text-[#1c5a87]", processing: "bg-[#dcecf8] text-[#1c5a87]",
  shipped: "bg-[#d5efea] text-[#125c51]", delivered: "bg-leaf-700 text-white", cancelled: "bg-[#eceeed] text-ink-soft", returned: "bg-danger-soft text-danger",
};
const PAYMENT_TONE: Record<PaymentStatus, string> = { unpaid: "bg-[#eceeed] text-ink-soft", submitted: "bg-millet-400 text-ink", paid: "bg-leaf-100 text-leaf-900", rejected: "bg-danger-soft text-danger", refunded: "bg-[#eceeed] text-ink-soft" };

export const StatusBadge = ({ status }: { status: OrderStatus }) => <span className={cx(pill, STATUS_TONE[status])}>{STATUS_LABEL.bn[status]}</span>;
export const PaymentBadge = ({ status }: { status: PaymentStatus }) => <span className={cx(pill, PAYMENT_TONE[status])}>{PAYMENT_LABEL.bn[status]}</span>;

const TAGS = { plain: "bg-[#eceeed] text-ink-soft", good: "bg-leaf-100 text-leaf-900", warn: "bg-millet-100 text-[#6b4a05]", bad: "bg-danger-soft text-danger", strong: "bg-ink text-white" } as const;
export const Tag = ({ tone = "plain", children }: { tone?: keyof typeof TAGS; children: ReactNode }) => <span className={cx(pill, TAGS[tone])}>{children}</span>;

export const PublishTag = ({ status }: { status: "draft" | "published" | "archived" }) =>
  status === "published" ? <Tag tone="good">প্রকাশিত</Tag> : status === "draft" ? <Tag tone="warn">খসড়া</Tag> : <Tag>আর্কাইভ</Tag>;

export interface TabItem {
  to: string;
  label: string;
  count?: number;
  /** For tabs that differ only in the query string. */
  active?: boolean;
}

export function Tabs({ items, label }: { items: TabItem[]; label: string }) {
  const style = (active: boolean) => cx("inline-flex min-h-11 items-center gap-2 border-b-[3px] px-3 font-semibold whitespace-nowrap", active ? "border-leaf-800 text-leaf-900" : "border-transparent text-ink-soft hover:text-ink");
  const count = (value: number | undefined) => (value ? <span className="rounded-full bg-leaf-100 px-2 text-[0.88rem] text-leaf-900">{formatNumber(value)}</span> : null);
  // On a phone the row scrolls sideways. The tab in use must not start outside the screen.
  const row = useRef<HTMLElement>(null);
  const { key } = useLocation();
  useEffect(() => {
    const active = row.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (row.current && active) row.current.scrollLeft = active.offsetLeft - (row.current.clientWidth - active.offsetWidth) / 2;
  }, [key]);
  return (
    <nav ref={row} className="swipe relative -mx-4 mb-5 flex border-b border-line px-2 sm:mx-0 sm:px-0" aria-label={label}>
      {items.map((item) =>
        item.active === undefined ? (
          <NavLink key={item.to} to={item.to} end className={({ isActive }) => style(isActive)}>{item.label}{count(item.count)}</NavLink>
        ) : (
          <Link key={item.to} to={item.to} className={style(item.active)} aria-current={item.active ? "page" : undefined}>{item.label}{count(item.count)}</Link>
        ),
      )}
    </nav>
  );
}

/** Asks once before something that cannot easily be undone. */
export const ConfirmButton = ({ ask, onClick, ...props }: ComponentProps<typeof Button> & { ask: string }) => (
  <Button {...props} onClick={(event) => { if (!window.confirm(ask)) event.preventDefault(); else onClick?.(event); }} />
);

interface ActionFormProps {
  /** Tells the page's action which job this form does. */
  intent: string;
  /** Hidden values that travel with the form. */
  fields?: Record<string, string | number | null | undefined>;
  children: (state: { errors: FieldErrors; busy: boolean }) => ReactNode;
  className?: string;
  /** Empties the form after success. For "add new" forms. */
  clears?: boolean;
  onDone?: () => void;
  /** Says nothing on success. For small forms whose result is visible at once. */
  quiet?: boolean;
  /** Sends the form to another page's action. */
  action?: string;
}

/**
 * A form with its own waiting state and its own errors, so many can sit on one page without mixing.
 * Problems appear inside the form. Success appears at the bottom of the screen, so it survives when the
 * page redraws around it.
 */
export function ActionForm({ intent, fields = {}, children, className, clears = false, onDone, quiet = false, action }: ActionFormProps) {
  const fetcher = useFetcher<Outcome>();
  const outcome = fetcher.data;
  const [round, setRound] = useState(0);
  const toast = useToast();
  const finished = useRef<(message: string) => void>(() => {});
  finished.current = (message) => {
    if (!quiet) toast({ message });
    if (clears) setRound((value) => value + 1);
    onDone?.();
  };
  // The answer arrives before the page reloads its data. Waiting for the reload would be too late: a form
  // that disappears because of its own success could then no longer say so.
  useEffect(() => {
    if (outcome?.ok) finished.current(outcome.message);
  }, [outcome]);
  return (
    <fetcher.Form key={round} method="post" action={action} className={className}>
      <input type="hidden" name="intent" value={intent} />
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value ?? ""} />)}
      {outcome?.ok === false && <Feedback outcome={outcome} />}
      {children({ errors: outcome?.errors ?? {}, busy: fetcher.state !== "idle" })}
    </fetcher.Form>
  );
}

interface EditRowProps {
  title: ReactNode;
  meta?: ReactNode;
  tags?: ReactNode;
  lead?: ReactNode;
  children: ReactNode;
  open?: boolean;
}

/** One line of a list that opens into its own form. The form is built only when opened, so long lists stay quick. */
export function EditRow({ title, meta, tags, lead, children, open = false }: EditRowProps) {
  const [opened, setOpened] = useState(open);
  return (
    <details className="group border-b border-line last:border-0" open={open} onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="flex min-h-15 items-center gap-3 py-2.5">
        {lead}
        {/* Tags sit beside the title when there is room and drop below it on a narrow phone. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="min-w-0 flex-[1_1_11rem] leading-snug"><span className="font-semibold">{title}</span>{meta && <span className="block text-[0.95rem] text-ink-soft">{meta}</span>}</span>
          {tags && <span className="flex flex-wrap items-center gap-2">{tags}</span>}
        </span>
        <ChevronDown size={20} className="shrink-0 text-ink-soft transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pt-2 pb-6">{opened && children}</div>
    </details>
  );
}

/** Two small arrows that move a row up or down in a list. */
export function MoveButtons({ id, first, last, name }: { id: string | number; first: boolean; last: boolean; name: string }) {
  const fetcher = useFetcher();
  const style = "grid size-9 place-content-center rounded-control hover:bg-leaf-50 disabled:opacity-30";
  return (
    <fetcher.Form method="post" className="flex shrink-0" onClick={(event) => event.stopPropagation()}>
      <input type="hidden" name="intent" value="move" /><input type="hidden" name="id" value={id} />
      <button name="direction" value="up" disabled={first || fetcher.state !== "idle"} className={style} aria-label={`উপরে নিন: ${name}`}><ArrowUp size={17} aria-hidden /></button>
      <button name="direction" value="down" disabled={last || fetcher.state !== "idle"} className={style} aria-label={`নিচে নিন: ${name}`}><ArrowDown size={17} aria-hidden /></button>
    </fetcher.Form>
  );
}

/** A search box that keeps the page's other filters. */
export function SearchBar({ placeholder, name = "q", keep = [], children }: { placeholder: string; name?: string; keep?: string[]; children?: ReactNode }) {
  const [params] = useSearchParams();
  return (
    <Form method="get" role="search" className="mb-5 flex flex-wrap items-end gap-2">
      {keep.map((field) => params.get(field) && <input key={field} type="hidden" name={field} value={params.get(field)!} />)}
      <span className="relative min-w-56 flex-1">
        <input type="search" name={name} defaultValue={params.get(name) ?? ""} key={params.get(name) ?? ""} placeholder={placeholder} aria-label={placeholder} className={cx(inputClass, "pr-12")} />
        <button className="absolute inset-y-0 right-0 grid w-12 place-content-center rounded-control text-leaf-800" aria-label="খুঁজুন"><Search size={20} aria-hidden /></button>
      </span>
      {children}
    </Form>
  );
}

/** Stays at the bottom of long forms so saving never needs scrolling. `name` and `value` travel with the main button. */
export const SaveBar = ({ busy, label = "সেভ করুন", name, value, children }: { busy: boolean; label?: string; name?: string; value?: string; children?: ReactNode }) => (
  <div className="sticky bottom-16 z-20 -mx-4 mt-6 flex flex-wrap items-center gap-3 border-t border-line bg-white px-4 py-3 sm:mx-0 sm:rounded-tile sm:border lg:bottom-4">
    <Button name={name} value={value} disabled={busy} className="min-w-32">{busy ? "সেভ হচ্ছে…" : label}</Button>
    {children}
  </div>
);

export const AdminPages = (props: Omit<PageLinksProps, "labels">) => (
  <PageLinks {...props} labels={{ page: (page, total) => `পাতা ${formatNumber(page)} / ${formatNumber(total)}`, prev: "আগের পাতা", next: "পরের পাতা" }} />
);

export const linkStyle = "font-semibold text-leaf-700 underline underline-offset-4 hover:text-leaf-900";
export const smallButton = (variant: "outline" | "quiet" = "outline") => buttonClass(variant, "sm");

/** Keeps other filters when one changes, and always goes back to the first page. */
export function withQuery(current: URLSearchParams, change: Record<string, string | number | null>): string {
  const next = new URLSearchParams(current);
  next.delete("page");
  for (const [key, value] of Object.entries(change)) {
    if (value === null || value === "") next.delete(key);
    else next.set(key, String(value));
  }
  const text = next.toString();
  return text ? `?${text}` : "?";
}
