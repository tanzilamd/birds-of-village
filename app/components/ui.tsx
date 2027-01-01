import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";

export const cx = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(" ");

// --- Buttons ----------------------------------------------------------------------

type Variant = "primary" | "accent" | "outline" | "quiet" | "danger" | "quietDanger" | "onDark";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-leaf-800 text-white hover:bg-leaf-900 active:bg-leaf-950",
  accent: "bg-millet-500 text-ink hover:bg-millet-400 active:bg-millet-600",
  outline: "border-2 border-leaf-800 text-leaf-800 bg-white hover:bg-leaf-50 active:bg-leaf-100",
  quiet: "text-leaf-800 hover:bg-leaf-50 active:bg-leaf-100",
  danger: "bg-danger text-white hover:bg-[#8f1d17]",
  quietDanger: "text-danger hover:bg-danger-soft active:bg-danger-soft",
  onDark: "border-2 border-leaf-200/50 text-white hover:bg-white/10 active:bg-white/15",
};
const SIZES: Record<Size, string> = { sm: "min-h-9 px-3.5 text-[0.95rem]", md: "min-h-11 px-5", lg: "min-h-13 px-7 text-lg" };

export const buttonClass = (variant: Variant = "primary", size: Size = "md", extra?: string): string =>
  cx("inline-flex items-center justify-center gap-2 rounded-control py-1.5 text-center leading-tight font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50", VARIANTS[variant], SIZES[size], extra);

export const Button = ({ variant, size, className, type = "submit", ...props }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) => (
  <button type={type} className={buttonClass(variant, size, className)} {...props} />
);

export const ButtonLink = ({ variant, size, className, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) => (
  <Link className={buttonClass(variant, size, typeof className === "string" ? className : undefined)} {...props} />
);

// --- Form fields ------------------------------------------------------------------

export const inputClass =
  "block w-full min-h-11 rounded-control border border-[#9db0a5] bg-white px-3.5 py-2 text-ink placeholder:text-ink-faint aria-invalid:border-danger aria-invalid:bg-danger-soft disabled:bg-leaf-50 disabled:text-ink-soft";

export interface FieldProps {
  label: ReactNode;
  name: string;
  hint?: ReactNode;
  error?: string;
  /** Text such as "optional" shown quietly after the label. */
  note?: string;
  className?: string;
}

/** Connects a label, hint and error message to one control so screen readers announce them together. */
function useFieldIds({ name, hint, error }: Pick<FieldProps, "name" | "hint" | "error">, id = name) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return { id, control: { id, name, "aria-describedby": describedBy, "aria-invalid": error ? (true as const) : undefined } };
}

function FieldShell({ id, label, hint, error, note, className, children }: Omit<FieldProps, "name"> & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
        {note && <span className="ml-1.5 text-[0.9rem] font-normal text-ink-faint">({note})</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-[0.95rem] leading-snug text-ink-soft">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-[0.95rem] leading-snug font-semibold text-danger">{error}</p>}
    </div>
  );
}

export function TextField({ label, name, hint, error, note, className, id: givenId, ...props }: FieldProps & Omit<ComponentProps<"input">, "name" | "className">) {
  const { id, control } = useFieldIds({ name, hint, error }, givenId);
  return (
    <FieldShell {...{ id, label, hint, error, note, className }}>
      <input className={inputClass} {...props} {...control} />
    </FieldShell>
  );
}

export function TextArea({ label, name, hint, error, note, className, id: givenId, rows = 3, ...props }: FieldProps & Omit<ComponentProps<"textarea">, "name" | "className">) {
  const { id, control } = useFieldIds({ name, hint, error }, givenId);
  return (
    <FieldShell {...{ id, label, hint, error, note, className }}>
      <textarea rows={rows} className={inputClass} {...props} {...control} />
    </FieldShell>
  );
}

export function SelectField({ label, name, hint, error, note, className, id: givenId, children, ...props }: FieldProps & Omit<ComponentProps<"select">, "name" | "className">) {
  const { id, control } = useFieldIds({ name, hint, error }, givenId);
  return (
    <FieldShell {...{ id, label, hint, error, note, className }}>
      <select className={cx(inputClass, "pr-9")} {...props} {...control}>{children}</select>
    </FieldShell>
  );
}

export function Check({ label, hint, className, ...props }: { label: ReactNode; hint?: ReactNode; className?: string } & Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <label className={cx("flex cursor-pointer items-start gap-3 py-1", className)}>
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-leaf-700" {...props} />
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="block text-[0.95rem] leading-snug text-ink-soft">{hint}</span>}
      </span>
    </label>
  );
}

// --- Messages ---------------------------------------------------------------------

type Tone = "info" | "good" | "warn" | "bad";
const TONES: Record<Tone, string> = {
  info: "border-pot-sky bg-[#eaf4fb]", good: "border-leaf-600 bg-leaf-50", warn: "border-millet-500 bg-millet-100", bad: "border-danger bg-danger-soft",
};

export function Notice({ tone = "info", title, children, className, role }: { tone?: Tone; title?: ReactNode; children?: ReactNode; className?: string; role?: "alert" | "status" }) {
  return (
    <div role={role} className={cx("rounded-control border-l-4 px-4 py-3", TONES[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-0.5 text-[0.98rem]" : "text-[0.98rem]"}>{children}</div>}
    </div>
  );
}

// --- Pages ------------------------------------------------------------------------

export interface PageLinksProps {
  page: number;
  pageSize: number;
  total: number;
  /** Address of a given page, including any filters. */
  href: (page: number) => string;
  labels: { page: (page: number, total: number) => string; prev: string; next: string };
}

export function PageLinks({ page, pageSize, total, href, labels }: PageLinksProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-3" aria-label={labels.page(page, pages)}>
      {page > 1 ? <ButtonLink to={href(page - 1)} variant="outline" size="sm" rel="prev">{labels.prev}</ButtonLink> : <span className="min-w-24" />}
      <span className="text-ink-soft">{labels.page(page, pages)}</span>
      {page < pages ? <ButtonLink to={href(page + 1)} variant="outline" size="sm" rel="next">{labels.next}</ButtonLink> : <span className="min-w-24" />}
    </nav>
  );
}
