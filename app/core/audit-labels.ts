/** Plain words for the technical names stored in the audit log. */
const LABELS: Record<string, string> = {
  login: "সাইন ইন", "login.failed": "সাইন ইন ব্যর্থ", setup: "প্রথম সেটআপ",
  "password.changed": "পাসওয়ার্ড বদল", "password.recovered": "পাসওয়ার্ড উদ্ধার", "sessions.ended": "অন্য ডিভাইস থেকে সাইন আউট",
  "team.added": "টিমে নতুন সদস্য", "team.updated": "টিম সদস্যের তথ্য বদল",
  "order.created": "হাতে অর্ডার যোগ", "order.status": "অর্ডারের ধাপ বদল", "order.edited": "অর্ডার সম্পাদনা", "order.courier": "কুরিয়ারের তথ্য", "orders.exported": "অর্ডারের তালিকা ডাউনলোড",
  "payment.verified": "পেমেন্ট গ্রহণ", "payment.rejected": "পেমেন্ট বাতিল", "payment.recorded": "পেমেন্ট যোগ", "payment.refunded": "টাকা ফেরত",
  "customer.saved": "কাস্টমারের তথ্য বদল", "customer.forgotten": "কাস্টমারের তথ্য মোছা",
  "product.created": "নতুন পণ্য", "product.updated": "পণ্য সম্পাদনা", "product.deleted": "পণ্য মোছা", "product.archived": "পণ্য আর্কাইভ", "product.imported": "CSV থেকে পণ্য",
  "product.bulk_publish": "একসঙ্গে পণ্য প্রকাশ", "product.bulk_draft": "একসঙ্গে পণ্য খসড়া", "product.bulk_archive": "একসঙ্গে পণ্য আর্কাইভ", "product.bulk_feature": "একসঙ্গে বাছাই করা পণ্যে যোগ", "product.bulk_unfeature": "একসঙ্গে বাছাই থেকে বাদ", "product.bulk_confirm_birds": "একসঙ্গে পাখির তালিকা নিশ্চিত",
  "stock.adjusted": "স্টক বদল", "review.approved": "মতামত প্রকাশ", "review.rejected": "মতামত লুকানো", "media.uploaded": "ছবি আপলোড", "media.deleted": "ছবি মোছা",
  "article.created": "নতুন লেখা", "article.updated": "লেখা সম্পাদনা", "article.deleted": "লেখা মোছা", "video.saved": "ভিডিও সেভ", "video.deleted": "ভিডিও মোছা",
  "settings.saved": "সেটিংস বদল", "delivery.saved": "ডেলিভারি এলাকা সেভ", "delivery.deleted": "ডেলিভারি এলাকা মোছা", "payment_method.saved": "পেমেন্ট পদ্ধতি বদল", "backup.downloaded": "ব্যাকআপ ডাউনলোড",
};

const GROUPS: Record<string, string> = {
  categories: "ক্যাটাগরি", species: "পাখির তালিকা", topics: "গাইডের বিষয়", faqs: "সাধারণ প্রশ্ন", pages: "তথ্যের পাতা", banners: "ব্যানার",
  announcements: "ঘোষণা", home_sections: "হোমপেজের অংশ", message_templates: "মেসেজ",
};

export function actionLabel(action: string): string {
  const known = LABELS[action];
  if (known) return known;
  const [group = "", verb] = action.split(".");
  return GROUPS[group] ? `${GROUPS[group]} ${verb === "deleted" ? "মোছা" : "সেভ"}` : action;
}
