import { notFound } from "~/server/outcome.server";

/** Any dashboard address that does not exist. Signing in still comes first, so strangers learn nothing. */
export const loader = () => {
  throw notFound();
};
export default function AdminNotFound() {
  return null;
}
