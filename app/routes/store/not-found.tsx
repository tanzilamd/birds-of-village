import { data } from "react-router";

/** Any address inside the shop that does not exist. */
export const loader = () => {
  throw data(null, { status: 404 });
};
export default function NotFound() {
  return null;
}
