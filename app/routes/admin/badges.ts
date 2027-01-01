import { getApp, requireArea } from "~/server/context.server";
import { adminBadges } from "~/server/services/reports.server";
import type { Route } from "./+types/badges";

export const middleware = [requireArea("dashboard")];

/** The small numbers in the menu, asked for again every minute while the dashboard is open. */
export const loader = ({ context }: Route.LoaderArgs) => adminBadges(getApp(context));
