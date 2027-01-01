import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useRevalidator, useSearchParams } from "react-router";
import { uploadImage } from "~/components/admin/image-field";
import { ActionForm, AdminPages, ConfirmButton, Empty, PageHead, Panel, Tag, withQuery } from "~/components/admin/parts";
import { CopyButton } from "~/components/store/copy";
import { Button } from "~/components/ui";
import { formatNumber, toBengaliDigits } from "~/core/digits";
import { mediaUrl } from "~/core/media";
import { pageNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { done, failed } from "~/server/outcome.server";
import { deleteMedia, listMedia } from "~/server/services/media.server";
import type { Route } from "./+types/media";

export const middleware = [requireArea("content")];

const PAGE_SIZE = 40;

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const page = pageNumber(url);
  return { ...(await listMedia(app, page, PAGE_SIZE)), page, store: app.env.MEDIA ? "R2" : "ডেটাবেজ" };
}

export async function action({ context, request }: Route.ActionArgs) {
  const form = await request.formData();
  return (await deleteMedia(getApp(context), getAdmin(context), String(form.get("id") ?? ""))) ? done("ছবি মুছে ফেলা হয়েছে।") : failed("ছবিটি কোথাও ব্যবহার হচ্ছে, তাই মোছা যায়নি।");
}

const size = (bytes: number) => (bytes >= 1_000_000 ? `${toBengaliDigits((bytes / 1_000_000).toFixed(1))} MB` : `${formatNumber(Math.ceil(bytes / 1000))} KB`);

export default function Media({ loaderData: { rows, total, bytes, page, store } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const { revalidate } = useRevalidator();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const add = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, 20);
    for (const [index, file] of list.entries()) {
      setNote(`${formatNumber(index + 1)}/${formatNumber(list.length)} আপলোড হচ্ছে…`);
      const result = await uploadImage(file);
      if (!result.ok) return setNote(result.message);
    }
    if (input.current) input.current.value = "";
    setNote("");
    await revalidate();
  };
  return (
    <>
      <PageHead title="ছবির ভান্ডার" actions={<><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => void add(event.target.files)} aria-label="ছবি আপলোড করুন" /><Button type="button" size="sm" onClick={() => input.current?.click()}><ImagePlus size={18} aria-hidden />ছবি আপলোড</Button></>}>{formatNumber(total)}টি ছবি, মোট {size(bytes)}। নতুন ছবি রাখা হচ্ছে {store}-এ।</PageHead>
      {note && <p role="status" className="mb-4 font-semibold text-leaf-700">{note}</p>}
      <Panel>
        {rows.length ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {rows.map((row) => (
              <li key={row.id} className="min-w-0">
                <img src={mediaUrl(row.image, 400)} alt={row.image.alt} loading="lazy" className="aspect-square w-full rounded-control border border-line bg-leaf-50 object-contain" />
                <p className="mt-1.5 flex items-center justify-between gap-2 text-[0.95rem]"><span className="text-ink-soft">{size(row.bytes)}</span>{row.used ? <Tag tone="good">ব্যবহার হচ্ছে</Tag> : <Tag>অব্যবহৃত</Tag>}</p>
                <div className="mt-1 flex items-center justify-between gap-1"><CopyButton value={mediaUrl(row.image, 1600)} label="লিংক কপি" done="কপি হয়েছে" />{!row.used && <ActionForm intent="delete" fields={{ id: row.id }}>{({ busy }) => <ConfirmButton variant="quietDanger" size="sm" className="!px-2" disabled={busy} ask="ছবিটি চিরতরে মুছে ফেলবেন?" aria-label="ছবি মুছুন"><Trash2 size={17} aria-hidden /></ConfirmButton>}</ActionForm>}</div>
              </li>
            ))}
          </ul>
        ) : <Empty title="এখনো কোনো ছবি নেই" text="পণ্যের পাতা থেকেও ছবি দেওয়া যায়। যেখান থেকেই দিন, সব এখানে জমা হয়।" />}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />
    </>
  );
}
