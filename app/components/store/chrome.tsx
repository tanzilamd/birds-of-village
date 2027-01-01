import { BookOpen, House, Menu, PackageSearch, Search, ShoppingBasket, Store, Video, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Form, Link, NavLink, useLocation, useNavigation } from "react-router";
import { NestPot } from "~/components/art/birds";
import { cx } from "~/components/ui";
import { mediaSrcSet, mediaUrl } from "~/core/media";
import { stripLang } from "~/core/lang";
import { formatPhone } from "~/core/phone";
import { useLocale } from "~/i18n";
import type { SiteData } from "~/server/services/settings.server";
import { useCartCount } from "./cart-count";

export function Logo({ site }: { site: SiteData }) {
  const { to } = useLocale();
  const { name } = site.settings.store;
  return (
    <Link to={to("/")} className="flex min-w-0 items-center gap-2 xs:gap-2.5" aria-label={name}>
      {site.logo ? (
        <img src={mediaUrl(site.logo, 400)} srcSet={mediaSrcSet(site.logo)} sizes="10rem" alt="" width={site.logo.w} height={site.logo.h} className="h-11 w-auto max-w-40 object-contain" />
      ) : (
        <>
          <NestPot tone="sky" bird="budgie" className="size-10 shrink-0 xs:size-11" />
          <span className="display text-[1.15rem] leading-none text-leaf-800 xs:text-[1.3rem]">{name}</span>
        </>
      )}
    </Link>
  );
}

function CartLink({ className }: { className?: string }) {
  const { t, to, num } = useLocale();
  const count = useCartCount();
  return (
    <Link to={to("/cart")} className={cx("relative inline-flex items-center gap-2 rounded-control font-semibold", className)} aria-label={count ? t.nav.cartCount(count) : t.nav.cart}>
      <span className="relative">
        <ShoppingBasket size={24} aria-hidden />
        {count > 0 && <span className="absolute -top-2 -right-2.5 grid h-5 min-w-5 place-content-center rounded-full bg-pot-coral px-1 text-xs leading-none text-white">{num(count)}</span>}
      </span>
      <span className="hidden xl:inline">{t.nav.cart}</span>
    </Link>
  );
}

export const SearchBox = ({ id, className }: { id: string; className?: string }) => {
  const { t, to } = useLocale();
  return (
    <Form action={to("/search")} role="search" className={cx("relative", className)}>
      <label htmlFor={id} className="sr-only">{t.nav.search}</label>
      <input id={id} name="q" type="search" enterKeyHint="search" maxLength={80} placeholder={t.nav.searchHint} className="h-11 w-full rounded-full border border-[#9db0a5] bg-white pr-12 pl-5 placeholder:text-ink-faint" />
      <button type="submit" className="absolute top-0.5 right-0.5 grid size-10 place-content-center rounded-full text-leaf-800 hover:bg-leaf-50" aria-label={t.nav.search}><Search size={20} aria-hidden /></button>
    </Form>
  );
};

const LanguageLink = ({ className }: { className?: string }) => {
  const { lang, t } = useLocale();
  const { pathname, search } = useLocation();
  const plain = stripLang(pathname);
  const other = lang === "bn" ? (plain === "/" ? "/en" : `/en${plain}`) : plain;
  return <a href={`${other}${search}`} hrefLang={lang === "bn" ? "en" : "bn"} lang={lang === "bn" ? "en" : "bn"} className={className} aria-label={t.nav.otherLangLabel}><span className="sm:hidden">{t.nav.otherLangShort}</span><span className="hidden sm:inline">{t.nav.otherLang}</span></a>;
};

export function Header({ site }: { site: SiteData }) {
  const { t, to, pick } = useLocale();
  const { announcement, categories, settings } = site;
  const menu = useRef<HTMLDetailsElement>(null);
  const location = useLocation();
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [location.key]);

  const links = [["/shop", t.nav.shop], ["/guides", t.nav.guides], ["/videos", t.nav.videos], ["/track", t.nav.track]] as const;
  const message = announcement && pick(announcement.message_bn, announcement.message_en);
  return (
    <>
      {announcement && (
        <aside aria-label={t.nav.notice} className="no-print bg-millet-400 px-4 py-2 text-center text-[0.98rem] leading-snug font-semibold">
          {announcement.href ? <a href={announcement.href.startsWith("/") ? to(announcement.href) : announcement.href} className="underline underline-offset-4">{message}</a> : message}
        </aside>
      )}
      <header className="no-print sticky top-0 z-40 border-b border-line bg-white">
        <div className="wrap flex h-17 items-center gap-2 lg:gap-7">
          <Logo site={site} />
          <nav className="hidden items-center gap-1 lg:flex" aria-label={t.nav.menu}>
            {links.map(([path, label]) => (
              <NavLink key={path} to={to(path)} prefetch="intent" className={({ isActive }) => cx("rounded-control px-3 py-2 font-semibold whitespace-nowrap", isActive ? "bg-leaf-100 text-leaf-900" : "hover:bg-leaf-50")}>{label}</NavLink>
            ))}
          </nav>
          <SearchBox id="search-top" className="ml-auto hidden max-w-sm flex-1 md:block" />
          <div className="ml-auto flex shrink-0 items-center md:ml-0 md:gap-1">
            {settings.language.englishEnabled && <LanguageLink className="rounded-control px-2 py-2 font-semibold text-leaf-800 hover:bg-leaf-50 sm:px-2.5" />}
            <CartLink className="min-h-11 px-2.5 hover:bg-leaf-50 sm:px-3" />
            <details ref={menu} className="group lg:hidden">
              <summary className="grid size-11 place-content-center rounded-control hover:bg-leaf-50" aria-label={t.nav.menu}>
                <Menu className="group-open:hidden" aria-hidden /><X className="hidden group-open:block" aria-hidden />
              </summary>
              <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.25rem)] overflow-y-auto border-b border-line bg-white pb-24">
                <div className="wrap py-5">
                  <SearchBox id="search-menu" className="mb-5 md:hidden" />
                  <ul className="grid grid-cols-2 gap-x-4 border-b border-line pb-4">
                    {[...links, ["/faq", t.nav.faq], ["/contact", t.nav.contact]].map(([path, label]) => (
                      <li key={path}><Link to={to(path!)} className="block py-2.5 text-lg font-semibold">{label}</Link></li>
                    ))}
                  </ul>
                  <p className="mt-4 mb-1 font-semibold text-ink-soft">{t.shop.category}</p>
                  <ul className="grid grid-cols-2 gap-x-4">
                    {categories.map((category) => <li key={category.slug}><Link to={to(`/shop/${category.slug}`)} className="block py-2 leading-snug">{pick(category.name_bn, category.name_en)}</Link></li>)}
                  </ul>
                </div>
              </div>
            </details>
          </div>
        </div>
        <LoadingBar />
      </header>
    </>
  );
}

/** Tells people on slow connections that their tap was noticed. */
function LoadingBar() {
  const { t } = useLocale();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="absolute inset-x-0 -bottom-px h-[3px] overflow-hidden" role="status">
      {busy && <><span className="sr-only">{t.nav.loading}</span><span className="loading-bar block h-full w-1/2 bg-millet-500" /></>}
    </div>
  );
}

/** Thumb-height navigation for phones. Hidden where a page has its own bottom button. */
export function BottomNav() {
  const { t, to } = useLocale();
  const { pathname } = useLocation();
  if (/^\/(product|cart|checkout)(\/|$)/.test(stripLang(pathname))) return null;
  const items = [["/", t.nav.home, House], ["/shop", t.nav.shop, Store], ["/guides", t.nav.guides, BookOpen], ["/videos", t.nav.videos, Video], ["/track", t.nav.trackShort, PackageSearch]] as const;
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label={t.nav.menu}>
      <ul className="grid grid-cols-5">
        {items.map(([path, label, Icon]) => (
          <li key={path}>
            <NavLink to={to(path)} end={path === "/"} className={({ isActive }) => cx("flex min-h-15 flex-col items-center justify-center gap-0.5 text-[0.85rem] leading-none", isActive ? "font-semibold text-leaf-800" : "text-ink-soft")}>
              <Icon size={23} aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer({ site }: { site: SiteData }) {
  const { t, to, pick, lang } = useLocale();
  const { store, social, contact } = site.settings;
  const socials = [["YouTube", social.youtube], ["Facebook", social.facebook], ["Messenger", social.messenger], ["Instagram", social.instagram], ["TikTok", social.tiktok]].filter(([, url]) => url) as Array<[string, string]>;
  const linkClass = "block py-1.5 hover:text-millet-400";
  return (
    <footer className="no-print mt-20 bg-leaf-900 pb-24 text-leaf-100 lg:pb-10">
      <div className="wrap grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <p className="display text-2xl text-white">{store.name}</p>
          <p className="mt-2 max-w-xs">{pick(store.taglineBn, store.taglineEn)}</p>
          {contact.phone && <p className="mt-4"><a href={`tel:${contact.phone}`} className="text-xl font-semibold text-white hover:text-millet-400">{formatPhone(contact.phone, lang)}</a></p>}
        </div>
        <nav aria-label={t.nav.shop}>
          <h2 className="mb-1.5 font-semibold text-white">{t.nav.shop}</h2>
          <ul>{site.categories.slice(0, 6).map((category) => <li key={category.slug}><Link to={to(`/shop/${category.slug}`)} className={linkClass}>{pick(category.name_bn, category.name_en)}</Link></li>)}</ul>
        </nav>
        <nav aria-label={t.nav.info}>
          <h2 className="mb-1.5 font-semibold text-white">{t.nav.info}</h2>
          <ul>
            <li><Link to={to("/track")} className={linkClass}>{t.nav.track}</Link></li>
            <li><Link to={to("/contact")} className={linkClass}>{t.nav.contact}</Link></li>
            <li><Link to={to("/faq")} className={linkClass}>{t.nav.faq}</Link></li>
            {site.pages.map((page) => <li key={page.slug}><Link to={to(`/p/${page.slug}`)} className={linkClass}>{pick(page.name_bn, page.name_en)}</Link></li>)}
          </ul>
        </nav>
        {socials.length > 0 && (
          <nav aria-label={t.nav.follow}>
            <h2 className="mb-1.5 font-semibold text-white">{t.nav.follow}</h2>
            <ul>{socials.map(([name, url]) => <li key={name}><a href={url} target="_blank" rel="noopener noreferrer" className={linkClass}>{name}</a></li>)}</ul>
          </nav>
        )}
      </div>
    </footer>
  );
}

