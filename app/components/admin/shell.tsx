import { Bell, BookOpen, Boxes, ChartColumn, ChevronRight, CircleUser, ExternalLink, HandCoins, House, Images, LayoutTemplate, Menu, MessageCircleQuestion, Package, PlaySquare, ReceiptText, ScrollText, Settings, Star, Store, Tags, Users, UsersRound, FileText, Bird, DatabaseBackup, type LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Form, Link, NavLink, useFetcher, useLocation, useNavigation } from "react-router";
import { NestPot } from "~/components/art/birds";
import { ToastProvider } from "~/components/toast";
import { cx } from "~/components/ui";
import { formatNumber } from "~/core/digits";
import { type Area, can, type Role, ROLE_LABEL } from "~/core/permissions";
import type { AdminBadges } from "~/server/services/reports.server";

interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
  area: Area;
  badge?: keyof AdminBadges;
}

const NAV: Array<{ title: string; items: NavEntry[] }> = [
  { title: "প্রতিদিনের কাজ", items: [
    { to: "/admin", label: "ড্যাশবোর্ড", icon: ChartColumn, area: "dashboard" },
    { to: "/admin/orders", label: "অর্ডার", icon: ReceiptText, area: "orders", badge: "newOrders" },
    { to: "/admin/payments", label: "পেমেন্ট যাচাই", icon: HandCoins, area: "payments", badge: "payments" },
    { to: "/admin/customers", label: "কাস্টমার", icon: UsersRound, area: "customers" } ] },
  { title: "দোকান", items: [
    { to: "/admin/products", label: "পণ্য", icon: Package, area: "catalog" },
    { to: "/admin/inventory", label: "স্টক", icon: Boxes, area: "inventory" },
    { to: "/admin/categories", label: "ক্যাটাগরি", icon: Tags, area: "catalog" },
    { to: "/admin/species", label: "পাখির তালিকা", icon: Bird, area: "catalog" } ] },
  { title: "ওয়েবসাইটের লেখা", items: [
    { to: "/admin/homepage", label: "হোমপেজ ও ব্যানার", icon: LayoutTemplate, area: "content" },
    { to: "/admin/articles", label: "গাইড ও ব্লগ", icon: BookOpen, area: "content" },
    { to: "/admin/videos", label: "ভিডিও", icon: PlaySquare, area: "content" },
    { to: "/admin/reviews", label: "ক্রেতার মতামত", icon: Star, area: "content", badge: "reviews" },
    { to: "/admin/faqs", label: "সাধারণ প্রশ্ন", icon: MessageCircleQuestion, area: "content" },
    { to: "/admin/pages", label: "তথ্যের পাতা", icon: FileText, area: "content" },
    { to: "/admin/media", label: "ছবির ভান্ডার", icon: Images, area: "content" } ] },
  { title: "ব্যবস্থাপনা", items: [
    { to: "/admin/settings", label: "সেটিংস", icon: Settings, area: "settings" },
    { to: "/admin/team", label: "টিম", icon: Users, area: "team" },
    { to: "/admin/audit", label: "কাজের রেকর্ড", icon: ScrollText, area: "audit" },
    { to: "/admin/backup", label: "ব্যাকআপ", icon: DatabaseBackup, area: "backup" } ] },
];

const Count = ({ value }: { value: number }) => (value > 0 ? <span className="ml-auto grid h-6 min-w-6 place-content-center rounded-full bg-millet-500 px-1.5 text-[0.85rem] font-semibold text-ink">{formatNumber(value)}</span> : null);

function NavList({ role, badges }: { role: Role; badges: AdminBadges }) {
  return NAV.map((group) => {
    const items = group.items.filter((item) => can(role, item.area));
    if (!items.length) return null;
    return (
      <div key={group.title} className="mb-5">
        <p className="mb-1 px-3 text-[0.9rem] text-leaf-200">{group.title}</p>
        <ul>
          {items.map(({ to, label, icon: Icon, badge }) => (
            <li key={to}>
              <NavLink to={to} end={to === "/admin"} className={({ isActive }) => cx("flex min-h-11 items-center gap-3 rounded-control px-3 leading-tight", isActive ? "bg-white font-semibold text-leaf-900" : "text-white hover:bg-white/10")}>
                <Icon size={20} className="shrink-0" aria-hidden />{label}{badge && <Count value={badges[badge]} />}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    );
  });
}

/** Asks for fresh counters every minute while the dashboard is on screen, and at once when it comes back. */
function useBadges(initial: AdminBadges): AdminBadges {
  const fetcher = useFetcher<AdminBadges>();
  const load = useRef(fetcher.load);
  load.current = fetcher.load;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void load.current("/admin/badges");
    };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return fetcher.data ?? initial;
}

export function AdminShell({ user, badges: initial, shopName, children }: { user: { name: string; role: Role }; badges: AdminBadges; shopName: string; children: ReactNode }) {
  const badges = useBadges(initial);
  const busy = useNavigation().state !== "idle";
  const drawer = useRef<HTMLDetailsElement>(null);
  const { key } = useLocation();
  useEffect(() => {
    if (drawer.current) drawer.current.open = false;
  }, [key]);
  const brand = <Link to="/admin" className="flex items-center gap-2.5"><NestPot tone="sky" bird="budgie" className="size-10" /><span className="leading-tight"><span className="block font-semibold text-white">{shopName}</span><span className="text-[0.9rem] text-leaf-200">ব্যবস্থাপনা</span></span></Link>;
  const bottom = [["/admin", "ড্যাশবোর্ড", ChartColumn, 0], ["/admin/orders", "অর্ডার", ReceiptText, badges.newOrders], ["/admin/products", "পণ্য", Package, 0], ["/admin/inventory", "স্টক", Boxes, 0]] as const;
  const allowed = { "/admin": true, "/admin/orders": can(user.role, "orders"), "/admin/products": can(user.role, "catalog"), "/admin/inventory": can(user.role, "inventory") } as Record<string, boolean>;

  return (
    <ToastProvider>
    <div className="min-h-dvh bg-[#f5f8f6] lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#content" className="sr-only z-50 rounded-control bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">মূল অংশে যান</a>
      <aside className="no-print sticky top-0 hidden h-dvh overflow-y-auto bg-leaf-900 px-3 py-5 lg:block" aria-label="মেনু"><div className="mb-6 px-2">{brand}</div><nav><NavList role={user.role} badges={badges} /></nav></aside>

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 bg-leaf-900 px-4 text-white lg:border-b lg:border-line lg:bg-white lg:px-8 lg:text-ink">
          <div className="lg:hidden">{brand}</div>
          <Link to="/" target="_blank" className="ml-auto hidden min-h-11 items-center gap-2 rounded-control px-3 font-semibold text-leaf-800 hover:bg-leaf-50 sm:inline-flex max-lg:text-white max-lg:hover:bg-white/10"><Store size={19} aria-hidden />দোকান দেখুন<ExternalLink size={15} aria-hidden /></Link>
          <Link to="/admin/notifications" className="relative ml-auto grid size-11 place-content-center rounded-control hover:bg-white/10 sm:ml-0 lg:hover:bg-leaf-50" aria-label={badges.unread ? `নোটিফিকেশন, ${formatNumber(badges.unread)}টি নতুন` : "নোটিফিকেশন"}>
            <Bell size={22} aria-hidden />{badges.unread > 0 && <span className="absolute top-1.5 right-1.5 grid h-4.5 min-w-4.5 place-content-center rounded-full bg-pot-coral px-1 text-[0.72rem] font-semibold text-white">{formatNumber(Math.min(badges.unread, 99))}</span>}
          </Link>
          <details className="group relative hidden lg:block">
            <summary className="flex min-h-11 items-center gap-2 rounded-control px-3 hover:bg-leaf-50"><CircleUser size={22} aria-hidden /><span className="leading-tight"><span className="block font-semibold">{user.name}</span><span className="text-[0.88rem] text-ink-soft">{ROLE_LABEL[user.role]}</span></span></summary>
            <div className="absolute right-0 mt-1 w-52 rounded-tile border border-line bg-white p-2"><AccountLinks /></div>
          </details>
          <div className="absolute inset-x-0 bottom-0 h-[3px] overflow-hidden" role="status">{busy && <><span className="sr-only">লোড হচ্ছে</span><span className="loading-bar block h-full w-1/2 bg-millet-500" /></>}</div>
        </header>
        <main id="content" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-5 pb-28 outline-none lg:px-8 lg:pt-7 lg:pb-14">{children}</main>
      </div>

      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="মেনু">
        <ul className="grid grid-cols-5">
          {bottom.map(([to, label, Icon, count]) => (
            <li key={to}>
              {allowed[to] && (
                <NavLink to={to} end={to === "/admin"} className={({ isActive }) => cx("flex min-h-15 flex-col items-center justify-center gap-0.5 text-[0.85rem] leading-none", isActive ? "font-semibold text-leaf-800" : "text-ink-soft")}>
                  <span className="relative"><Icon size={22} aria-hidden />{count > 0 && <span className="absolute -top-1.5 -right-2.5 grid h-4.5 min-w-4.5 place-content-center rounded-full bg-pot-coral px-1 text-[0.7rem] font-semibold text-white">{formatNumber(count)}</span>}</span>{label}
                </NavLink>
              )}
            </li>
          ))}
          <li>
            <details ref={drawer} className="group">
              <summary className="flex min-h-15 flex-col items-center justify-center gap-0.5 text-[0.85rem] leading-none text-ink-soft group-open:font-semibold group-open:text-leaf-800"><Menu size={22} aria-hidden />সব মেনু</summary>
              <div className="fixed inset-x-0 top-16 bottom-15 overflow-y-auto bg-leaf-900 px-4 pt-5 pb-10">
                <NavList role={user.role} badges={badges} />
                <div className="rounded-tile bg-white p-3"><p className="px-2 pb-1 font-semibold">{user.name}, {ROLE_LABEL[user.role]}</p><Link to="/" target="_blank" className="flex min-h-11 items-center gap-2 rounded-control px-2 hover:bg-leaf-50"><House size={18} aria-hidden />দোকান দেখুন</Link><AccountLinks /></div>
              </div>
            </details>
          </li>
        </ul>
      </nav>
    </div>
    </ToastProvider>
  );
}

const AccountLinks = () => (
  <>
    <Link to="/admin/account" className="flex min-h-11 items-center justify-between rounded-control px-2 hover:bg-leaf-50">আমার অ্যাকাউন্ট<ChevronRight size={17} aria-hidden /></Link>
    <Form method="post" action="/admin/logout"><button className="flex min-h-11 w-full items-center rounded-control px-2 text-left font-semibold text-danger hover:bg-danger-soft">সাইন আউট</button></Form>
  </>
);
