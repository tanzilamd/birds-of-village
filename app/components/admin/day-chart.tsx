import { useState } from "react";
import { cx } from "~/components/ui";
import { dayNumberStart, formatDate } from "~/core/dates";
import { formatNumber, toBengaliDigits } from "~/core/digits";

interface DayChartProps {
  title: string;
  /** Says exactly what is counted. */
  note: string;
  points: Array<{ day: number; value: number }>;
  format: (value: number) => string;
}

/** The smallest "clean" top value (1, 2, 5, 10, 20, 50 ...) that fits, split into two steps. */
function niceTop(max: number): number {
  if (max <= 2) return 2;
  const power = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((step) => step * power).find((value) => value >= max && value % 2 === 0) ?? max;
}

const shortDay = (day: number) => toBengaliDigits(new Date(dayNumberStart(day) + 12 * 3_600_000).getUTCDate());

/** One measure per day as thin columns. Values show on hover, tap and keyboard focus, and in a table. */
export function DayChart({ title, note, points, format }: DayChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const top = niceTop(Math.max(...points.map((point) => point.value)));
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const shown = active === null ? null : points[active]!;
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-start justify-between gap-3">
        <span><span className="block font-semibold">{title}</span><span className="block text-[0.95rem] text-ink-soft" aria-live="polite">{shown ? <><strong className="font-semibold text-ink">{format(shown.value)}</strong>, {formatDate(dayNumberStart(shown.day))}</> : `${note} মোট ${format(total)}`}</span></span>
        <button type="button" onClick={() => setTable(!table)} className="shrink-0 rounded-control px-2 py-1 text-[0.95rem] text-leaf-700 underline underline-offset-4 hover:bg-leaf-50">{table ? "চার্ট" : "তালিকা"}</button>
      </figcaption>
      {table ? (
        <table className="mt-3 w-full text-[0.95rem] tabular-nums">
          <thead className="sr-only"><tr><th scope="col">দিন</th><th scope="col">{title}</th></tr></thead>
          <tbody>{points.map((point) => <tr key={point.day} className="border-b border-line last:border-0"><th scope="row" className="py-1 text-left font-normal">{formatDate(dayNumberStart(point.day))}</th><td className="py-1 text-right font-semibold">{format(point.value)}</td></tr>)}</tbody>
        </table>
      ) : (
        <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-2" onPointerLeave={() => setActive(null)}>
          <div className="relative h-36 w-max text-right text-[0.85rem] leading-none text-ink-faint tabular-nums" aria-hidden="true">
            <span className="invisible">{formatNumber(top)}</span>
            {[1, 0.5, 0].map((part) => <span key={part} className="absolute right-0 translate-y-1/2" style={{ bottom: `${part * 100}%` }}>{formatNumber(top * part)}</span>)}
          </div>
          <div className="relative h-36">
            {[1, 0.5].map((part) => <span key={part} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${part * 100}%` }} aria-hidden="true" />)}
            <div className="absolute inset-0 flex border-b border-[#9db0a5]">
              {points.map((point, index) => (
                <button
                  key={point.day} type="button" onPointerEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} onClick={() => setActive(index)}
                  aria-label={`${formatDate(dayNumberStart(point.day))}: ${format(point.value)}`} className="group flex h-full flex-1 items-end justify-center px-px focus-visible:outline-offset-[-2px]"
                >
                  <span className={cx("block w-full max-w-6 rounded-t-[4px] transition-colors", active === index ? "bg-leaf-800" : "bg-leaf-600")} style={{ height: point.value ? `max(3px, ${(point.value / top) * 100}%)` : 0 }} />
                </button>
              ))}
            </div>
          </div>
          <span />
          <div className="flex pt-1.5 text-center text-[0.85rem] leading-none text-ink-faint tabular-nums" aria-hidden="true">
            {points.map((point, index) => <span key={point.day} className={cx("flex-1", active === index && "font-semibold text-ink")}>{(points.length - 1 - index) % 3 === 0 || active === index ? shortDay(point.day) : ""}</span>)}
          </div>
        </div>
      )}
    </figure>
  );
}
