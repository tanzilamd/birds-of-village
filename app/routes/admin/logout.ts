import { redirect } from "react-router";
import { getApp } from "~/server/context.server";
import { endSession } from "~/server/services/auth.server";
import type { Route } from "./+types/logout";

/** Signing out only works as a form post, so a link on another page cannot do it. */
export const loader = () => redirect("/admin");

export async function action({ context, request }: Route.ActionArgs) {
  return redirect("/admin/login", { headers: { "Set-Cookie": await endSession(getApp(context), request) } });
}
