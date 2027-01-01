import { Link } from "react-router";
import { z } from "zod";
import { ActionForm, Empty, PageHead, Panel, Tabs } from "~/components/admin/parts";
import { CopyButton } from "~/components/store/copy";
import { Button, Notice, TextField } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { formatTaka } from "~/core/digits";
import { formatPhone } from "~/core/phone";
import { optionalLine, parseForm, recordId, wholeNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, failed } from "~/server/outcome.server";
import { listPayments, reviewPayment } from "~/server/services/orders.server";
import { adminBadges } from "~/server/services/reports.server";
import type { Route } from "./+types/payments";

export const middleware = [requireArea("payments")];

const STATUSES = ["submitted", "verified", "rejected"] as const;

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const status = STATUSES.find((item) => item === url.searchParams.get("status")) ?? "submitted";
  const [rows, badges] = await Promise.all([listPayments(app, status), adminBadges(app)]);
  return { rows, status, waiting: badges.payments };
}

const schema = z.object({ paymentId: recordId("পেমেন্ট"), decision: z.enum(["accept", "reject"]), amount: wholeNumber("টাকার পরিমাণ"), note: optionalLine("নোট", 200) });

export async function action({ context, request }: Route.ActionArgs) {
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  const { decision, ...review } = parsed.data;
  const result = await reviewPayment(getApp(context), getAdmin(context), { ...review, accept: decision === "accept" });
  return result.ok ? done("হয়ে গেছে।") : failed("এই পেমেন্ট এর মধ্যে দেখা হয়ে গেছে। পাতাটি নতুন করে খুলুন।");
}

export default function Payments({ loaderData: { rows, status, waiting } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="পেমেন্ট যাচাই" />
      <Tabs label="পেমেন্টের অবস্থা" items={[{ to: "?", label: "যাচাই বাকি", count: waiting, active: status === "submitted" }, { to: "?status=verified", label: "গ্রহণ করা", active: status === "verified" }, { to: "?status=rejected", label: "মেলেনি", active: status === "rejected" }]} />
      {status === "submitted" && rows.length > 0 && <Notice tone="warn" className="mb-5" title="আগে নিজের অ্যাপে মেলান">bKash বা Nagad অ্যাপের Statement-এ Transaction ID আর টাকার পরিমাণ দেখুন। শুধু কাস্টমারের কথায় বা স্ক্রিনশট দেখে গ্রহণ করবেন না।</Notice>}
      <Panel>
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
                <div className="grid gap-3 lg:grid-cols-[1fr_1.35fr] lg:gap-8">
                  <div className="leading-snug">
                    <p className="text-2xl font-semibold">{formatTaka(row.amount)}</p>
                    <p>{row.method_name}{row.sender_number && `, ${formatPhone(row.sender_number)} থেকে`}</p>
                    {row.reference && <p className="mt-2 flex flex-wrap items-center gap-2"><strong className="text-lg font-semibold tracking-wide">{row.reference}</strong><CopyButton value={row.reference} label="কপি" done="কপি হয়েছে" /></p>}
                    <p className="mt-2 text-ink-soft"><Link to={`/admin/orders/${row.order_no}`} className="font-semibold text-leaf-700 underline underline-offset-4">{row.order_no}</Link>, {row.customer_name}</p>
                    <p className="text-[0.95rem] text-ink-faint">{formatDateTime(row.created_at)}</p>
                    {row.review_note && <p className="text-ink-soft">{row.review_note}</p>}
                  </div>
                  {status === "submitted" && (
                    <ActionForm intent="review" fields={{ paymentId: row.id }} className="rounded-control bg-leaf-50 p-4">
                      {({ errors, busy }) => (
                        <>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <TextField label="কত টাকা এসেছে" name="amount" id={`amount-${row.id}`} inputMode="numeric" defaultValue={row.amount} error={errors.amount} hint={row.amount !== row.total ? `অর্ডারের মোট ${formatTaka(row.total)}` : undefined} />
                            <TextField label="নোট" name="note" id={`note-${row.id}`} note="ঐচ্ছিক" error={errors.note} hint="না মিললে কাস্টমারও দেখবেন" />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2"><Button name="decision" value="accept" disabled={busy}>টাকা পেয়েছি, গ্রহণ করুন</Button><Button name="decision" value="reject" variant="outline" disabled={busy}>মেলেনি</Button></div>
                        </>
                      )}
                    </ActionForm>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title={status === "submitted" ? "যাচাই করার মতো পেমেন্ট নেই" : "এখানে এখনো কিছু নেই"} text={status === "submitted" ? "কাস্টমার Transaction ID দিলে এখানে আসবে।" : undefined} />}
      </Panel>
    </>
  );
}
