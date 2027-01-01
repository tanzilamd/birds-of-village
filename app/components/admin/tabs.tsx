import { Tabs } from "./parts";

/** Pages that belong together share one row of tabs. */
export const HomeTabs = () => (
  <Tabs label="হোমপেজের অংশ" items={[{ to: "/admin/homepage", label: "সাজানো" }, { to: "/admin/banners", label: "ব্যানার" }, { to: "/admin/announcements", label: "উপরের ঘোষণা" }]} />
);

export const SettingsTabs = () => (
  <Tabs
    label="সেটিংস"
    items={[
      { to: "/admin/settings", label: "দোকান ও যোগাযোগ" }, { to: "/admin/settings/delivery", label: "ডেলিভারি" }, { to: "/admin/settings/payments", label: "পেমেন্ট" },
      { to: "/admin/settings/notifications", label: "নোটিফিকেশন" }, { to: "/admin/settings/messages", label: "কাস্টমারের মেসেজ" }, { to: "/admin/settings/website", label: "ওয়েবসাইট ও Google" },
    ]}
  />
);
