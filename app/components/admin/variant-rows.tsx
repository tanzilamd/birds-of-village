import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Check, cx, inputClass } from "~/components/ui";
import { formatPercent, formatTaka, toLatinDigits } from "~/core/digits";
import type { FieldErrors } from "~/core/validation";
import type { AdminVariant } from "~/server/services/products.server";

interface Row {
  key: number;
  id: number | null;
  labelBn: string;
  labelEn: string;
  price: string;
  salePrice: string;
  stock: string;
  /** Stock on screen when the page opened. The server refuses the change if an order moved it meanwhile. */
  stockWas: number | null;
  lowStockThreshold: string;
  sku: string;
  isActive: boolean;
}

let counter = 0;
const blank = (): Row => ({ key: (counter += 1), id: null, labelBn: "", labelEn: "", price: "", salePrice: "", stock: "", stockWas: null, lowStockThreshold: "5", sku: "", isActive: true });
const fromSaved = (variant: AdminVariant): Row => ({
  key: (counter += 1), id: variant.id, labelBn: variant.label_bn, labelEn: variant.label_en, price: variant.price ? String(variant.price) : "", salePrice: variant.sale_price === null ? "" : String(variant.sale_price),
  stock: String(variant.stock_qty), stockWas: variant.stock_qty, lowStockThreshold: String(variant.low_stock_threshold), sku: variant.sku, isActive: variant.is_active === 1,
});
const amount = (text: string) => Number(toLatinDigits(text).replace(/\D/g, "")) || 0;

export function VariantRows({ initial, errors }: { initial: AdminVariant[]; errors: FieldErrors }) {
  const [rows, setRows] = useState<Row[]>(() => (initial.length ? initial.map(fromSaved) : [blank()]));
  const set = (key: number, change: Partial<Row>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const move = (index: number, step: number) => {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(index + step, 0, row!);
    setRows(next);
  };
  const many = rows.length > 1;

  return (
    <div>
      <input type="hidden" name="variants" value={JSON.stringify(rows.map(({ key: _, ...row }) => row))} />
      {errors.variants && <p role="alert" className="mb-3 rounded-control bg-danger-soft px-4 py-2.5 font-semibold text-danger">{errors.variants}</p>}
      <ul className="space-y-4">
        {rows.map((row, index) => {
          const field = (name: keyof Row, label: string, props: { hint?: string; numeric?: boolean; placeholder?: string } = {}) => {
            const error = errors[`variants.${index}.${name}`];
            const id = `variant-${row.key}-${name}`;
            return (
              <div>
                <label htmlFor={id} className="mb-1 block text-[0.98rem] font-semibold">{label}</label>
                <input id={id} value={String(row[name] ?? "")} onChange={(event) => set(row.key, { [name]: event.target.value })} inputMode={props.numeric ? "numeric" : undefined} placeholder={props.placeholder} aria-invalid={error ? true : undefined} className={inputClass} autoComplete="off" />
                {error ? <p className="mt-1 text-[0.95rem] leading-snug font-semibold text-danger">{error}</p> : props.hint && <p className="mt-1 text-[0.92rem] leading-snug text-ink-soft">{props.hint}</p>}
              </div>
            );
          };
          const [price, sale] = [amount(row.price), amount(row.salePrice)];
          const saving = sale > 0 && sale < price ? `${formatTaka(price - sale)} কম, ${formatPercent(((price - sale) / price) * 100)}` : undefined;
          return (
            <li key={row.key} className={cx("rounded-control border border-line p-4", !row.isActive && "bg-[#f5f6f5]")}>
              <div className="grid grid-cols-3 gap-3 md:grid-cols-4">
                <div className="col-span-3 md:col-span-1">{field("labelBn", "সাইজ বা ওজন", { placeholder: "যেমন ৫০০ গ্রাম", hint: many ? undefined : "একটিই সাইজ হলে ফাঁকা রাখা যায়" })}</div>
                {field("price", "দাম", { numeric: true })}
                {field("salePrice", "ছাড়ের দাম", { numeric: true, placeholder: "ঐচ্ছিক", hint: saving })}
                {field("stock", "স্টক", { numeric: true, placeholder: "০" })}
              </div>
              <details className="group mt-3" open={Boolean(errors[`variants.${index}.sku`] || errors[`variants.${index}.lowStockThreshold`])}>
                <summary className="flex min-h-9 items-center gap-1 text-[0.98rem] text-leaf-700"><span className="underline underline-offset-4">SKU, সতর্কতা ও অন্যান্য</span><ChevronDown size={17} className="transition-transform group-open:rotate-180" aria-hidden /></summary>
                <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {field("lowStockThreshold", "কত থাকলে সতর্ক করব", { numeric: true })}
                  {field("sku", "SKU", { hint: "ফাঁকা রাখলে নিজে তৈরি হবে" })}
                  {field("labelEn", "সাইজ, ইংরেজিতে", { placeholder: "500 g" })}
                  <Check label="বিক্রি চালু" checked={row.isActive} onChange={(event) => set(row.key, { isActive: event.target.checked })} className="md:mt-7" />
                </div>
                {many && (
                  <div className="mt-3 flex flex-wrap items-center gap-1">
                    <Button type="button" variant="quiet" size="sm" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={17} aria-hidden />উপরে</Button>
                    <Button type="button" variant="quiet" size="sm" disabled={index === rows.length - 1} onClick={() => move(index, 1)}><ArrowDown size={17} aria-hidden />নিচে</Button>
                    <Button type="button" variant="quietDanger" size="sm" onClick={() => setRows(rows.filter((item) => item.key !== row.key))}><Trash2 size={17} aria-hidden />এই সাইজ সরান</Button>
                  </div>
                )}
              </details>
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => setRows([...rows, blank()])}><Plus size={17} aria-hidden />আরেকটি সাইজ যোগ করুন</Button>
    </div>
  );
}
