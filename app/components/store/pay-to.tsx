import { formatPhone } from "~/core/phone";
import { useLocale } from "~/i18n";
import type { PaymentMethod } from "~/server/services/settings.server";
import { CopyButton } from "./copy";

type Method = Pick<PaymentMethod, "account_number" | "account_type" | "instructions_bn" | "instructions_en">;

/** Where and how to send money for bKash or Nagad. */
export function PayTo({ method, amount }: { method: Method; amount: number | null }) {
  const { t, pick, lang } = useLocale();
  const { manual } = t.checkout;
  const how = method.account_type === "merchant" ? manual.merchant : method.account_type === "agent" ? manual.agent : manual.personal;
  const extra = pick(method.instructions_bn, method.instructions_en);
  return (
    <div className="rounded-control bg-millet-100 p-4">
      {amount !== null && <p className="text-lg font-semibold">{manual.send(amount)}</p>}
      <p>{how}</p>
      <p className="mt-1.5 flex flex-wrap items-center gap-3"><strong className="text-2xl font-semibold tracking-wide">{formatPhone(method.account_number, lang)}</strong><CopyButton value={method.account_number} label={manual.copy} done={manual.copied} /></p>
      {extra && <p className="mt-2 whitespace-pre-line">{extra}</p>}
      <p className="mt-2 text-[0.95rem] text-ink-soft">{manual.check}</p>
    </div>
  );
}
