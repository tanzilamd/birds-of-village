import { data } from "react-router";
import type { FieldErrors } from "~/core/validation";

/** What every admin form gets back: one sentence for the owner, plus a message for each wrong field. */
export interface Outcome {
  ok: boolean;
  message: string;
  errors?: FieldErrors;
}

export const done = (message: string) => data<Outcome>({ ok: true, message });

/** Status 400 also tells the Worker that nothing changed, so stored public pages stay valid. */
export const failed = (message: string, errors?: FieldErrors) => data<Outcome>({ ok: false, message, errors }, { status: 400 });

export const checkFields = (errors: FieldErrors) => failed(errors._form ?? "লাল চিহ্নিত ঘরগুলো ঠিক করে আবার চেষ্টা করুন।", errors);
export const unknownAction = () => failed("কাজটি বোঝা যায়নি। পাতাটি নতুন করে খুলে আবার চেষ্টা করুন।");

/** For pages about one record: `throw notFound()` when it does not exist. */
export const notFound = () => data(null, { status: 404 });
