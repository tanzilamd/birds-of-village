import { Download, FileUp } from "lucide-react";
import { useState } from "react";
import { data, Form, Link, useNavigation } from "react-router";
import { PageHead, Panel, Tag } from "~/components/admin/parts";
import { Button, buttonClass, Notice } from "~/components/ui";
import { formatNumber, formatTaka } from "~/core/digits";
import { getApp, requireArea } from "~/server/context.server";
import { type applyImport, importParts, type ImportPlan, planImport } from "~/server/services/import.server";
import type { Route } from "./+types/products-import";

export const middleware = [requireArea("catalog")];
export const loader = () => null;

/** Reads the file and answers with exactly what it would change. Nothing is saved here. */
export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const file = (await request.formData()).get("file");
  const refuse = (message: string) => data({ message, plan: null, parts: [], name: "" }, { status: 400 });
  if (!(file instanceof File) || !file.size) return refuse("একটি CSV ফাইল বাছুন।");
  if (file.size > 1_500_000) return refuse("ফাইলটি খুব বড়। ১ MB-এর ছোট ফাইল দিন।");
  const csv = await file.text();
  // A spreadsheet saved as .xlsx starts with "PK". It has to be saved as CSV first.
  if (csv.startsWith("PK")) return refuse('এটি Excel ফাইল। Excel-এ File > Save As থেকে "CSV UTF-8 (Comma delimited)" হিসেবে সেভ করে সেই ফাইল দিন।');
  const plan = await planImport(app, csv);
  return data({ message: "", plan, parts: plan.problems.length ? [] : importParts(csv, plan), name: file.name }, { status: 400 });
}

export default function ImportProducts({ actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  const [name, setName] = useState("");
  return (
    <>
      <PageHead title="CSV থেকে পণ্য যোগ" back={{ to: "/admin/products", label: "সব পণ্য" }}>Excel বা Google Sheets-এ তালিকা বানিয়ে অনেক পণ্য একবারে দিন। নতুন পণ্য সব সময় খসড়া হিসেবে আসবে, আপনি দেখে প্রকাশ করবেন।</PageHead>
      {actionData?.message && <Notice tone="bad" role="alert" className="mb-5">{actionData.message}</Notice>}
      {actionData?.plan ? (
        <Plan key={actionData.parts[0] ?? "empty"} plan={actionData.plan} parts={actionData.parts} name={actionData.name} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="১. নমুনা ফাইল নিন" text="কলামের নাম বদলাবেন না। একই পণ্যের একাধিক সাইজ হলে প্রতিটি সাইজ আলাদা সারিতে, একই নামে লিখুন।">
            <div className="flex flex-wrap gap-3"><a href="/admin/products/template?kind=empty" className={buttonClass("outline")}><Download size={18} aria-hidden />ফাঁকা ফাইল</a><a href="/admin/products/template?kind=sample" className={buttonClass("outline")}><Download size={18} aria-hidden />উদাহরণসহ</a></div>
            <dl className="mt-5 space-y-1.5 text-[0.98rem]">
              {[
                ["name_bn", "পণ্যের বাংলা নাম (লাগবেই)"], ["price", "দাম, শুধু সংখ্যা (লাগবেই)"], ["size_bn", "সাইজ, যেমন ৫০০ গ্রাম"], ["stock", "কয়টি আছে। ফাঁকা রাখলে আগের পণ্যের স্টক বদলাবে না"], ["category", "ক্যাটাগরির নাম"], ["species", "পাখির নাম, একাধিক হলে ; দিয়ে"],
                ["checked", "পাখি, উপাদান ও ব্যবহারবিধি নিজে মিলিয়ে দেখে থাকলে yes। না লিখলে কাস্টমার এগুলো দেখবেন না"], ["sku", "আগের পণ্যের SKU দিলে শুধু দাম ও স্টক বদলাবে"],
              ].map(([column, text]) => <div key={column} className="flex gap-3"><dt className="w-20 shrink-0 font-semibold">{column}</dt><dd className="text-ink-soft">{text}</dd></div>)}
            </dl>
          </Panel>
          <Panel title="২. ফাইল দিন" text="আপলোডের পর আগে দেখাবে কী কী বদলাবে। আপনি রাজি হলে তবেই যোগ হবে।">
            <Form method="post" encType="multipart/form-data">
              <label className="grid cursor-pointer place-content-center justify-items-center gap-2 rounded-control border-2 border-dashed border-[#9db0a5] p-8 text-center hover:bg-leaf-50 has-focus-visible:outline-3 has-focus-visible:outline-millet-500"><FileUp size={30} className="text-leaf-700" aria-hidden /><span className="font-semibold">{name || "CSV ফাইল বাছুন"}</span><input type="file" name="file" accept=".csv,text/csv" required className="sr-only" onChange={(event) => setName(event.target.files?.[0]?.name ?? "")} /></label>
              <Button className="mt-4" disabled={busy || !name}>{busy ? "দেখা হচ্ছে…" : "মিলিয়ে দেখুন"}</Button>
            </Form>
          </Panel>
        </div>
      )}
    </>
  );
}

type PartResult = Awaited<ReturnType<typeof applyImport>>;

function Plan({ plan, parts, name }: { plan: ImportPlan; parts: string[]; name: string }) {
  const [next, setNext] = useState(0);
  const [running, setRunning] = useState(false);
  const [sum, setSum] = useState({ created: 0, updated: 0 });
  const [stopped, setStopped] = useState<string[]>([]);
  const finished = parts.length > 0 && next === parts.length;

  /** Each part is safe to send again, so after a lost connection this simply goes on where it stopped. */
  const run = async () => {
    setRunning(true);
    setStopped([]);
    for (let index = next; index < parts.length; index += 1) {
      let result: PartResult;
      try {
        const form = new FormData();
        form.set("csv", parts[index]!);
        result = (await (await fetch("/admin/products/import/part", { method: "POST", body: form })).json()) as PartResult;
      } catch {
        setStopped(["সংযোগ কেটে গেছে। আবার চাপলে বাকিটুকু যোগ হবে, আগেরগুলো দুইবার হবে না।"]);
        break;
      }
      setSum((current) => ({ created: current.created + result.created, updated: current.updated + result.updated }));
      if (result.problems.length) {
        setStopped(result.problems.map((problem) => problem.message));
        break;
      }
      setNext(index + 1);
    }
    setRunning(false);
  };

  if (finished) {
    return (
      <Notice tone="good" role="status" title={`${formatNumber(sum.created)}টি নতুন পণ্য যোগ হয়েছে, ${formatNumber(sum.updated)}টির দাম বা স্টক বদলেছে`}>
        {sum.created > 0 ? <Link to="/admin/products?status=draft" className="font-semibold underline underline-offset-4">খসড়াগুলো দেখে প্রকাশ করুন</Link> : <Link to="/admin/products" className="font-semibold underline underline-offset-4">সব পণ্য দেখুন</Link>}
      </Notice>
    );
  }
  return (
    <Panel title={`"${name}" ফাইলে যা পাওয়া গেল`} text={next === 0 && !running ? "এখনো কিছু বদলায়নি।" : `${formatNumber(parts.length)}টি ভাগের ${formatNumber(next)}টি শেষ।`}>
      <p className="mb-4 flex flex-wrap gap-2"><Tag tone="good">{formatNumber(plan.products.length)}টি নতুন পণ্য</Tag><Tag tone="warn">{formatNumber(plan.updates.length)}টি বদলাবে</Tag><Tag>{formatNumber(plan.unchanged)}টি একই আছে</Tag>{plan.problems.length > 0 && <Tag tone="bad">{formatNumber(plan.problems.length)}টি সমস্যা</Tag>}</p>
      {plan.problems.length > 0 && (
        <Notice tone="bad" className="mb-4" title="আগে এগুলো ফাইলে ঠিক করুন">
          <ul className="mt-1 space-y-1">{plan.problems.slice(0, 50).map((problem) => <li key={`${problem.row}-${problem.message}`}>{problem.row > 0 && <strong className="font-semibold">সারি {formatNumber(problem.row)}: </strong>}{problem.message}</li>)}</ul>
        </Notice>
      )}
      {plan.products.length > 0 && (
        <div className="mb-5"><h3 className="mb-1 font-semibold">নতুন পণ্য</h3>
          <ul className="border-t border-line">{plan.products.map((product) => <li key={`${product.nameBn}-${product.variants[0]?.row}`} className="border-b border-line py-2 leading-snug"><strong className="font-semibold">{product.nameBn}</strong><span className="text-ink-soft">, {product.categoryName || "ক্যাটাগরি নেই"}</span><span className="block text-ink-soft">{product.variants.map((variant) => `${variant.labelBn ? `${variant.labelBn} ` : ""}${formatTaka(variant.salePrice ?? variant.price)}, স্টক ${formatNumber(variant.stock)}`).join(" | ")}</span></li>)}</ul>
        </div>
      )}
      {plan.updates.length > 0 && (
        <div className="mb-5"><h3 className="mb-1 font-semibold">যেগুলোর দাম বা স্টক বদলাবে</h3>
          <ul className="border-t border-line">
            {plan.updates.map((update) => (
              <li key={update.sku} className="border-b border-line py-2 leading-snug"><strong className="font-semibold">{update.name}</strong> <span className="text-ink-soft">({update.sku})</span>
                <span className="block text-ink-soft">{[update.price !== update.was.price && `দাম ${formatTaka(update.was.price)} থেকে ${formatTaka(update.price)}`, update.salePrice !== update.was.salePrice && `ছাড়ের দাম ${update.was.salePrice === null ? "ছিল না" : formatTaka(update.was.salePrice)}, হবে ${update.salePrice === null ? "থাকবে না" : formatTaka(update.salePrice)}`, update.stock !== null && update.stock !== update.was.stock && `স্টক ${formatNumber(update.was.stock)} থেকে ${formatNumber(update.stock)}`].filter(Boolean).join(", ")}</span></li>
            ))}
          </ul>
        </div>
      )}
      {stopped.length > 0 && <Notice tone="bad" role="alert" className="mb-4" title="মাঝপথে থেমেছে">{stopped.map((message) => <p key={message}>{message}</p>)}</Notice>}
      <div className="flex flex-wrap gap-3">
        {parts.length > 0 && <Button type="button" onClick={() => void run()} disabled={running}>{running ? `যোগ হচ্ছে, ${formatNumber(next)}/${formatNumber(parts.length)}…` : next > 0 || stopped.length > 0 ? "বাকিটুকু যোগ করুন" : "ঠিক আছে, যোগ করুন"}</Button>}
        {!running && <Link to="/admin/products/import" className={buttonClass("outline")}>অন্য ফাইল দিন</Link>}
      </div>
    </Panel>
  );
}
