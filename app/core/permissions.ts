export const ROLES = ["owner", "manager", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const AREAS = ["dashboard", "orders", "payments", "customers", "catalog", "inventory", "content", "settings", "team", "audit", "backup"] as const;
export type Area = (typeof AREAS)[number];

/** What each role may open and change. The server checks this on every admin request. */
export const ROLE_AREAS: Record<Role, readonly Area[]> = {
  owner: AREAS,
  manager: ["dashboard", "orders", "payments", "customers", "catalog", "inventory", "content", "settings"],
  staff: ["dashboard", "orders", "customers", "inventory"],
};

export const can = (role: Role, area: Area): boolean => ROLE_AREAS[role].includes(area);

export const ROLE_LABEL: Record<Role, string> = { owner: "মালিক", manager: "ম্যানেজার", staff: "কর্মী" };
export const ROLE_HELP: Record<Role, string> = {
  owner: "সবকিছু দেখতে ও বদলাতে পারবেন।",
  manager: "অর্ডার, পণ্য, কনটেন্ট ও সেটিংস চালাতে পারবেন। টিম, অডিট ও ব্যাকআপ দেখতে পারবেন না।",
  staff: "শুধু অর্ডার, কাস্টমার ও স্টকের কাজ করতে পারবেন।",
};
