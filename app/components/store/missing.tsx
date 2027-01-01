import { NestPot } from "~/components/art/birds";
import { SearchBox } from "~/components/store/chrome";
import { ButtonLink } from "~/components/ui";
import { useLocale } from "~/i18n";

/** Shown inside the shop for an address that leads nowhere, such as an old link to a product that is gone. */
export function Missing() {
  const { t, to } = useLocale();
  return (
    <div className="wrap grid justify-items-center gap-4 pt-10 pb-4 text-center sm:pt-16">
      <title>{t.errors.notFound}</title>
      <NestPot tone="sky" className="w-36" />
      <h1 className="display text-3xl">{t.errors.notFound}</h1>
      <p className="max-w-md text-ink-soft">{t.errors.notFoundText}</p>
      <SearchBox id="missing-search" className="mt-2 w-full max-w-sm" />
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <ButtonLink to={to("/shop")} variant="primary">{t.common.goShop}</ButtonLink>
        <ButtonLink to={to("/")} variant="outline">{t.nav.home}</ButtonLink>
      </div>
    </div>
  );
}
