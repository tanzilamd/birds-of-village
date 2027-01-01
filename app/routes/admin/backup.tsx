import { Download } from "lucide-react";
import { type MouseEvent, useState } from "react";
import { PageHead, Panel } from "~/components/admin/parts";
import { buttonClass, Notice } from "~/components/ui";
import { toDateInput } from "~/core/dates";
import { formatNumber, toBengaliDigits } from "~/core/digits";
import { getApp, requireArea } from "~/server/context.server";
import { BACKUP_TABLES, type BackupPart, databaseSize } from "~/server/services/maintenance.server";
import type { Route } from "./+types/backup";

export const middleware = [requireArea("backup")];

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  return { bytes: await databaseSize(app), tables: BACKUP_TABLES, name: `birds-of-village-backup-${toDateInput(app.now)}.json` };
}

/** Cloudflare's free plan allows 500 MB for one database. */
const LIMIT = 500_000_000;

/** Reads every table piece by piece and joins them here. No single request is heavy, however big the shop is. */
async function collect(tables: readonly string[], onProgress: (percent: number) => void): Promise<Blob> {
  const result: Record<string, unknown[]> = {};
  for (const [index, table] of tables.entries()) {
    const rows: unknown[] = [];
    let after: number | null = 0;
    while (after !== null) {
      const response = await fetch(`/admin/backup/part?table=${table}&after=${after}`);
      if (!response.ok || response.redirected) throw new Error("The backup was interrupted");
      const part = (await response.json()) as BackupPart;
      rows.push(...part.rows);
      after = part.next;
    }
    result[table] = rows;
    onProgress(Math.round(((index + 1) / tables.length) * 100));
  }
  return new Blob([JSON.stringify({ madeAt: new Date().toISOString(), tables: result })], { type: "application/json" });
}

function DownloadBackup({ tables, name }: { tables: readonly string[]; name: string }) {
  const [state, setState] = useState<number | "ready" | "saved" | "failed">("ready");
  const busy = typeof state === "number";
  const start = async (event: MouseEvent) => {
    event.preventDefault();
    if (busy) return;
    setState(0);
    try {
      const address = URL.createObjectURL(await collect(tables, setState));
      const link = document.createElement("a");
      link.href = address;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
      setState("saved");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <a href="/admin/backup/download" onClick={start} aria-disabled={busy} className={buttonClass("primary")}><Download size={18} aria-hidden />{busy ? `নামানো হচ্ছে, ${formatNumber(state)}%` : "ব্যাকআপ নামান"}</a>
      <div role="status">
        {state === "saved" && <Notice tone="good" className="mt-4" title="ব্যাকআপ নেমে গেছে">ফাইলের নাম {name}। ফোনে থাকলে Downloads ফোল্ডারে দেখুন।</Notice>}
        {state === "failed" && <Notice tone="bad" className="mt-4" title="পুরোটা নামানো যায়নি">ইন্টারনেট দেখে আবার চাপুন। সাইন ইন শেষ হয়ে গেলে পাতাটি নতুন করে খুলুন।</Notice>}
      </div>
    </>
  );
}

export default function Backup({ loaderData: { bytes, tables, name } }: Route.ComponentProps) {
  const used = bytes === null ? null : Math.max(1, Math.round((bytes / LIMIT) * 100));
  return (
    <>
      <PageHead title="ব্যাকআপ" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="পুরো তথ্য নামিয়ে রাখুন" text="পণ্য, অর্ডার, কাস্টমার, লেখা ও সেটিংস একটি ফাইলে। মাসে অন্তত একবার নামিয়ে নিরাপদ জায়গায় রাখুন।">
          <DownloadBackup tables={tables} name={name} />
          <Notice tone="warn" className="mt-4" title="ফাইলটি গোপন রাখুন">এতে কাস্টমারের নাম, ফোন ও ঠিকানা আছে। কাউকে পাঠাবেন না, GitHub-এও রাখবেন না। পাসওয়ার্ড ও ছবির ফাইল এতে থাকে না।</Notice>
        </Panel>
        <Panel title="ভুল করে কিছু মুছে গেলে" text="Cloudflare নিজেও ডেটাবেজের পুরোনো অবস্থা কয়েক দিন ধরে রাখে (Time Travel)। ফিরিয়ে আনার ধাপগুলো টেকনিক্যাল ম্যানুয়ালে লেখা আছে।">
          {bytes !== null && used !== null && (
            <>
              <p>ডেটাবেজের মাপ {bytes >= 1_000_000 ? `${toBengaliDigits((bytes / 1_000_000).toFixed(1))} MB` : `${formatNumber(Math.ceil(bytes / 1000))} KB`}</p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-leaf-100" role="img" aria-label={`ফ্রি প্ল্যানের ৫০০ MB-এর ${formatNumber(used)} শতাংশ`}><span className="block h-full rounded-full bg-leaf-600" style={{ width: `${Math.min(100, used)}%` }} /></div>
              <p className="mt-1 text-[0.95rem] text-ink-soft">ফ্রি প্ল্যানে ৫০০ MB পর্যন্ত রাখা যায়।</p>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
