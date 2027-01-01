import { Plus, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { inputClass } from "~/components/ui";
import { toSearchText } from "~/core/text";
import type { PickerItem } from "~/server/services/products.server";

/** Search a list, tap to add, tap to remove. Used to connect products, videos and guides. */
export function Picker({ label, name, items, initial, hint, empty = "এখনো কিছু যোগ করা হয়নি।" }: { label: string; name: string; items: PickerItem[]; initial: number[]; hint?: string; empty?: string }) {
  const id = useId();
  const [chosen, setChosen] = useState(initial);
  const [query, setQuery] = useState("");
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const words = toSearchText(query).split(" ").filter(Boolean);
  const matches = words.length ? items.filter((item) => !chosen.includes(item.id) && words.every((word) => toSearchText(item.label, item.hint).includes(word))).slice(0, 8) : [];
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {chosen.map((value) => <input key={value} type="hidden" name={`${name}[]`} value={value} />)}
      {chosen.length ? (
        <ul className="mb-2 space-y-1.5">
          {chosen.map((value) => (
            <li key={value} className="flex items-center justify-between gap-2 rounded-control bg-leaf-50 py-1 pr-1 pl-3 leading-snug">
              <span>{byId.get(value)?.label ?? `#${value}`}</span>
              <button type="button" onClick={() => setChosen(chosen.filter((item) => item !== value))} className="grid size-9 shrink-0 place-content-center rounded-control hover:bg-white" aria-label={`সরান: ${byId.get(value)?.label ?? value}`}><X size={17} aria-hidden /></button>
            </li>
          ))}
        </ul>
      ) : <p className="mb-2 text-[0.95rem] text-ink-faint">{empty}</p>}
      <input id={id} type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (matches[0]) { setChosen([...chosen, matches[0].id]); setQuery(""); } } }} placeholder="নাম লিখে খুঁজুন" className={inputClass} autoComplete="off" />
      {words.length > 0 && (
        <ul className="mt-1 rounded-control border border-line bg-white p-1" role="status">
          {matches.map((item) => <li key={item.id}><button type="button" onClick={() => { setChosen([...chosen, item.id]); setQuery(""); }} className="flex min-h-11 w-full items-center gap-2 rounded-control px-3 py-1.5 text-left leading-snug hover:bg-leaf-50"><Plus size={17} className="shrink-0 text-leaf-700" aria-hidden /><span>{item.label}{item.hint && <span className="ml-2 text-[0.92rem] text-ink-faint">{item.hint}</span>}</span></button></li>)}
          {!matches.length && <li className="px-3 py-2 text-ink-soft">মেলেনি</li>}
        </ul>
      )}
      {hint && <p className="mt-1 text-[0.95rem] text-ink-soft">{hint}</p>}
    </div>
  );
}
