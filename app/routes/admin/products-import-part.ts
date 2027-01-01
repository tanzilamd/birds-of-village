import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { applyImport } from "~/server/services/import.server";
import type { Route } from "./+types/products-import-part";

export const middleware = [requireArea("catalog")];

/** Saves one small part of an import. The browser sends the parts one after another and shows the progress. */
export async function action({ context, request }: Route.ActionArgs) {
  const csv = String((await request.formData()).get("csv") ?? "");
  const result = await applyImport(getApp(context), getAdmin(context), csv);
  return Response.json(result, { status: result.problems.length ? 400 : 200 });
}

export const loader = () => new Response("Method not allowed", { status: 405 });
