import { NestPot } from "~/components/art/birds";
import { ButtonLink } from "~/components/ui";

/** Shared by pages that show "nothing here" in a friendly way. */
export function EmptyShelf({ title, text, to, label }: { title: string; text: string; to: string; label: string }) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-3 py-14 text-center">
      <NestPot tone="leaf" className="w-32" />
      <h2 className="display text-2xl">{title}</h2>
      <p className="text-ink-soft">{text}</p>
      <ButtonLink to={to} variant="primary" className="mt-2">{label}</ButtonLink>
    </div>
  );
}
