import { cleanLine } from "~/core/text";
import { getAdmin, getApp } from "~/server/context.server";
import { can } from "~/core/permissions";
import { saveUpload } from "~/server/services/media.server";
import type { Route } from "./+types/media-upload";

/** Pictures are used by products, guides and settings, so any of those three permissions is enough. */
export async function action({ context, request }: Route.ActionArgs) {
  const actor = getAdmin(context);
  if (!(["catalog", "content", "settings"] as const).some((area) => can(actor.role, area))) throw new Response("এই অংশ দেখার অনুমতি আপনার নেই।", { status: 403 });
  if (Number(request.headers.get("Content-Length") ?? 0) > 20_000_000) return Response.json({ ok: false, message: "ছবিটি খুব বড়।" }, { status: 413 });
  const form = await request.formData();
  const files = form.getAll("files").filter((file): file is File => file instanceof File && file.size > 0);
  const result = await saveUpload(getApp(context), actor, files, cleanLine(String(form.get("alt") ?? "")).slice(0, 150));
  return Response.json(result, { status: result.ok ? 200 : 400 });
}

export const loader = () => new Response("Method not allowed", { status: 405 });
