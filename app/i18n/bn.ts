import { formatNumber, formatTaka } from "~/core/digits";

const n = (value: number) => formatNumber(value, "bn");
const taka = (value: number) => formatTaka(value, "bn");

/** Every word a customer sees. English lives in en.ts and must have exactly the same shape. */
export const bn = {
  nav: {
    home: "হোম", shop: "দোকান", guides: "গাইড", videos: "ভিডিও", blog: "ব্লগ", track: "অর্ডার ট্র্যাক", cart: "কার্ট", menu: "মেনু", close: "বন্ধ করুন",
    contact: "যোগাযোগ", faq: "সাধারণ প্রশ্ন", skip: "মূল অংশে যান", otherLang: "English", otherLangShort: "EN", trackShort: "ট্র্যাক", otherLangLabel: "EN, Switch to English", notice: "ঘোষণা", search: "খুঁজুন",
    searchHint: "খাবার, হাঁড়ি, গাইড…", allCategories: "সব ক্যাটাগরি", info: "তথ্য", follow: "আমাদের পাতা", loading: "লোড হচ্ছে", cartCount: (count: number) => `কার্টে ${n(count)}টি পণ্য`,
  },
  common: {
    seeAll: "সব দেখুন", back: "ফিরে যান", from: "থেকে", retry: "আবার চেষ্টা করুন", goShop: "দোকান দেখুন", goGuides: "পরিচর্যার গাইড", required: "আবশ্যক", optional: "ঐচ্ছিক", newTab: "নতুন ট্যাবে খুলবে",
    page: (page: number, total: number) => `পাতা ${n(page)} / ${n(total)}`, prev: "আগের পাতা", next: "পরের পাতা", preview: "এটি খসড়া। শুধু আপনি দেখতে পাচ্ছেন।", edit: "সম্পাদনা", onlyBengali: "লেখাটি এখন শুধু বাংলায় আছে।",
  },
  home: { pickBird: "কোন পাখির জন্য খুঁজছেন?", birdHint: "হাঁড়িতে চাপ দিন", emptyTitle: "দোকান সাজানো হচ্ছে", emptyText: "পণ্য যোগ হলেই এখানে দেখা যাবে। ততক্ষণে ভিডিও আর গাইড দেখতে পারেন।", channel: "ইউটিউব চ্যানেলে যান" },
  shop: {
    title: "দোকান", all: "সব পণ্য", results: (count: number) => `${n(count)}টি পণ্য`, resultsFor: (query: string) => `"${query}"-এর ফলাফল`, filters: "ফিল্টার", category: "ক্যাটাগরি", bird: "পাখি", anyBird: "সব পাখি",
    sort: "সাজান", sorts: { relevance: "প্রাসঙ্গিক", new: "নতুন আগে", price_low: "কম দাম আগে", price_high: "বেশি দাম আগে" }, inStock: "শুধু স্টকে আছে", onSale: "শুধু ছাড়ে আছে", apply: "দেখুন", clear: "ফিল্টার মুছুন",
    emptyTitle: "এই খোঁজে কোনো পণ্য মেলেনি", emptyText: "বানান একটু বদলে দেখুন, অথবা ফিল্টার মুছে সব পণ্য দেখুন।", emptyShopTitle: "এখনো কোনো পণ্য নেই", emptyShopText: "নতুন পণ্য যোগ হলেই এখানে পাবেন।",
  },
  product: {
    add: "কার্টে যোগ করুন", adding: "যোগ হচ্ছে…", added: "কার্টে যোগ হয়েছে", viewCart: "কার্ট দেখুন", chooseSize: "সাইজ বাছুন", size: "সাইজ", qty: "পরিমাণ", less: "এক কমান", more: "এক বাড়ান",
    inStock: "স্টকে আছে", soldOut: "স্টক শেষ", onlyLeft: (count: number) => `মাত্র ${n(count)}টি বাকি`, isNew: "নতুন", save: (amount: number) => `${taka(amount)} কম`, oldPrice: "আগের দাম", nowPrice: "এখনকার দাম", sku: "পণ্য কোড", standard: "সাধারণ",
    details: "বিস্তারিত", ingredients: "উপাদান", usage: "ব্যবহারের নিয়ম", suits: "যেসব পাখির জন্য", related: "আরও দেখুন", videos: "এই পণ্যের ভিডিও", guides: "সংশ্লিষ্ট গাইড", askStock: "স্টক এলে জানতে যোগাযোগ করুন",
    image: (index: number, total: number) => `ছবি ${n(index)} / ${n(total)}`, noPhoto: "ছবি শীঘ্রই আসছে", share: "শেয়ার", limit: (count: number) => `একবারে সর্বোচ্চ ${n(count)}টি নেওয়া যাবে`,
    errors: { gone: "পণ্যটি এখন পাওয়া যাচ্ছে না", soldOut: "এই সাইজটি এইমাত্র শেষ হয়ে গেছে", limit: "এর বেশি যোগ করা যাবে না" },
  },
  reviews: {
    title: "ক্রেতাদের মতামত", none: "এখনো কোনো মতামত নেই।", verified: "যাচাই করা ক্রেতা", stars: (rating: number) => `৫-এর মধ্যে ${n(rating)}`, summary: (count: number) => `${n(count)}টি মতামত`,
    write: "মতামত দিন", rating: "কত তারা দেবেন?", body: "কেমন লাগল?", send: "মতামত পাঠান", thanks: "ধন্যবাদ। দেখে নিয়ে প্রকাশ করা হবে।", failed: "মতামত পাঠানো যায়নি।", starName: (rating: number) => `${n(rating)} তারা`,
  },
  cart: {
    title: "আপনার কার্ট", empty: "কার্ট এখন খালি", emptyText: "দোকান থেকে পছন্দের পণ্য যোগ করুন।", remove: "সরান", update: "হালনাগাদ", subtotal: "পণ্যের দাম", delivery: "ডেলিভারি চার্জ", deliveryLater: "জেলা বাছলে দেখা যাবে",
    checkout: "অর্ডার করতে এগোন", keepShopping: "আরও কিনুন", each: "প্রতিটি", removed: "কার্ট থেকে সরানো হয়েছে", freeFrom: (amount: number) => `${taka(amount)} বা বেশি কিনলে ডেলিভারি ফ্রি`,
    issues: {
      unavailable: "এই পণ্যটি এখন আর বিক্রি হচ্ছে না", out_of_stock: "স্টক শেষ, তাই মোটে ধরা হয়নি",
      reduced: (count: number) => `এখন ${n(count)}টি পর্যন্ত নেওয়া যাবে, তাই পরিমাণ কমানো হয়েছে`, price_changed: (from: number) => `দাম বদলেছে, আগে ছিল ${taka(from)}`,
    },
  },
  checkout: {
    title: "অর্ডার করুন", who: "কে নেবেন", name: "নাম", phone: "মোবাইল নম্বর", phoneHint: "এই নম্বরে ফোন করে অর্ডার নিশ্চিত করা হতে পারে", where: "কোথায় পাঠাব", district: "জেলা", chooseDistrict: "জেলা বাছুন", area: "থানা বা এলাকা",
    address: "পুরো ঠিকানা", addressHint: "বাড়ি বা হোল্ডিং, রোড, গ্রাম বা মহল্লা", note: "অর্ডার নিয়ে কিছু বলার থাকলে", pay: "টাকা কীভাবে দেবেন", summary: "অর্ডারের হিসাব", subtotal: "পণ্যের দাম", delivery: "ডেলিভারি চার্জ", free: "ফ্রি", pickDistrict: "জেলা বাছুন",
    total: "সর্বমোট", place: "অর্ডার নিশ্চিত করুন", placing: "অর্ডার পাঠানো হচ্ছে…", items: (count: number) => `${n(count)}টি পণ্য`, noAccount: "অ্যাকাউন্ট খুলতে হবে না।",
    manual: {
      send: (amount: number) => `${taka(amount)} পাঠান`, personal: "Send Money করুন এই নম্বরে", merchant: "Payment করুন এই নম্বরে", agent: "Cash Out করুন এই নম্বরে", copy: "নম্বর কপি", copied: "কপি হয়েছে", reference: "Transaction ID", referenceHint: "টাকা পাঠানোর পর মেসেজে যে কোড আসে",
      sender: "যে নম্বর থেকে পাঠিয়েছেন", check: "আমরা মিলিয়ে দেখার পর পেমেন্ট নিশ্চিত হবে। PIN বা OTP কাউকে দেবেন না।",
    },
    closed: "এখন অনলাইনে অর্ডার নেওয়া হচ্ছে না", closedText: "একটু পরে আবার দেখুন, অথবা আমাদের সঙ্গে যোগাযোগ করুন।", noZone: "এই জেলায় এখনো অনলাইনে অর্ডার নেওয়া শুরু হয়নি। আমাদের সঙ্গে যোগাযোগ করুন।", minOrder: (amount: number) => `কমপক্ষে ${taka(amount)} টাকার পণ্য নিতে হবে`,
    errors: {
      check: "কয়েকটি ঘর ঠিক করতে হবে", name: "আপনার নাম লিখুন", phone: "সঠিক মোবাইল নম্বর লিখুন, যেমন 01712345678", district: "জেলা বাছুন", address: "পুরো ঠিকানা লিখুন, অন্তত ৮ অক্ষর", payment: "টাকা দেওয়ার একটি পদ্ধতি বাছুন", reference: "Transaction ID লিখুন, অন্তত ৬ অক্ষর",
      too_long: "লেখাটি একটু ছোট করুন", changed: "এর মধ্যে দাম, স্টক বা ডেলিভারি চার্জ বদলেছে। নতুন হিসাবটি দেখে আবার নিশ্চিত করুন।", empty: "কার্টে কেনার মতো কোনো পণ্য নেই।", closed: "এখন অনলাইনে অর্ডার নেওয়া হচ্ছে না।", min_order: "ন্যূনতম অর্ডারের চেয়ে কম হয়েছে।",
      no_delivery: "এই জেলায় এখনো ডেলিভারি চালু হয়নি।", bad_payment: "এই পেমেন্ট পদ্ধতি এখন চালু নেই। অন্যটি বাছুন।", reference_needed: "Transaction ID লিখুন।", reference_used: "এই Transaction ID আগে ব্যবহার করা হয়েছে। আবার মিলিয়ে দেখুন।", failed: "অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।", slow_down: "অল্প সময়ে অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট পর আবার করুন।",
    },
  },
  order: {
    thanks: "অর্ডার পেয়েছি, ধন্যবাদ!", thanksText: "অর্ডার নম্বরটি রেখে দিন। আমরা দেখে নিশ্চিত করব।", number: "অর্ডার নম্বর", placed: "অর্ডারের সময়", status: "অবস্থা", steps: "অর্ডারের ধাপ", items: "পণ্য", deliverTo: "যেখানে যাবে", payment: "পেমেন্ট", paid: "পরিশোধ হয়েছে", due: "বাকি আছে", dueCod: "ডেলিভারির সময় দেবেন",
    discount: "ছাড়", courier: "কুরিয়ার", tracking: "ট্র্যাকিং নম্বর", help: "অর্ডার নিয়ে কথা বলতে চান?", saveNumber: "নম্বর কপি", copied: "কপি হয়েছে", payNow: "পেমেন্টের তথ্য পাঠান", paySend: "যাচাইয়ের জন্য পাঠান", payWaiting: "Transaction ID পেয়েছি। মিলিয়ে দেখে জানাব।", shopNote: "দোকান থেকে জানিয়েছে:", payRejected: "আগের Transaction ID মেলেনি। ঠিক নম্বরটি আবার দিন।",
    payErrors: { handled: "আগের তথ্যটি এখনো যাচাই হচ্ছে।", used: "এই Transaction ID আগে ব্যবহার করা হয়েছে।", closed: "এই অর্ডারে এখন পেমেন্টের তথ্য নেওয়া যাচ্ছে না।", too_many: "অনেকবার চেষ্টা হয়েছে। আমাদের সঙ্গে যোগাযোগ করুন।", missing: "অর্ডারটি পাওয়া যায়নি।", reference: "Transaction ID লিখুন, অন্তত ৬ অক্ষর" },
    step: { new: "অর্ডার পেয়েছি", pending: "নিশ্চিত করার অপেক্ষায়", confirmed: "নিশ্চিত হয়েছে", processing: "প্রস্তুত হচ্ছে", shipped: "পাঠানো হয়েছে", delivered: "পৌঁছে গেছে", cancelled: "বাতিল হয়েছে", returned: "ফেরত এসেছে" },
    message: { new: "আমরা অর্ডারটি পেয়েছি।", pending: "নিশ্চিত করার অপেক্ষায় আছে। আমরা যোগাযোগ করব।", confirmed: "অর্ডার নিশ্চিত হয়েছে।", processing: "আপনার পার্সেল প্রস্তুত হচ্ছে।", shipped: "পার্সেল পথে আছে।", delivered: "পার্সেল পৌঁছে গেছে।", cancelled: "অর্ডারটি বাতিল হয়েছে।", returned: "পার্সেলটি ফেরত এসেছে।" },
  },
  track: {
    title: "অর্ডার ট্র্যাক করুন", text: "অর্ডার নম্বর আর অর্ডারে দেওয়া মোবাইল নম্বর লিখুন।", number: "অর্ডার নম্বর", numberHint: "যেমন BV-1234-5678", phone: "মোবাইল নম্বর", submit: "অর্ডার দেখুন", finding: "খোঁজা হচ্ছে…",
    errors: { not_found: "এই নম্বর দুটির সঙ্গে কোনো অর্ডার মেলেনি। আবার মিলিয়ে দেখুন।", slow_down: "অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পর আবার করুন।" },
  },
  guides: {
    title: "পাখি পালনের গাইড", text: "খাঁচা থেকে খাবার, ডিম থেকে বাচ্চা: নিয়মিত কাজে লাগে এমন লেখা।", all: "সব বিষয়", empty: "এই বিষয়ে এখনো কোনো লেখা নেই", emptyText: "নতুন গাইড লেখা চলছে। ততক্ষণে ভিডিও দেখতে পারেন।", minutes: (count: number) => `${n(count)} মিনিটের পড়া`,
    contents: "এই লেখায়", products: "এই গাইডে যা কাজে লাগবে", videos: "সংশ্লিষ্ট ভিডিও", more: "আরও পড়ুন", updated: "হালনাগাদ", sources: "তথ্যসূত্র", searchHint: "গাইডে খুঁজুন",
    review: { needs_review: "এই লেখাটি এখনো যাচাই করা হয়নি।", owner_reviewed: "নিজেদের খামারের অভিজ্ঞতা থেকে দেখে নেওয়া।", vet_reviewed: "ভেটেরিনারি চিকিৎসক দেখে দিয়েছেন।" },
    disclaimer: "এটি সাধারণ পরিচর্যার তথ্য, চিকিৎসা নয়। পাখি অসুস্থ মনে হলে ভেটেরিনারি চিকিৎসকের কাছে নিন।", blogTitle: "ব্লগ", blogText: "খামার আর দোকানের খবর।",
  },
  videos: { title: "ভিডিও", text: "আমাদের ইউটিউব চ্যানেল থেকে, বিষয় অনুযায়ী সাজানো।", play: (title: string) => `ভিডিও চালান: ${title}`, all: "সব ভিডিও", products: "এই ভিডিওর সঙ্গে সম্পর্কিত পণ্য", guides: "এ নিয়ে লেখা গাইড", more: "আরও ভিডিও", onYouTube: "ইউটিউবে দেখুন", empty: "এই বিষয়ে এখনো কোনো ভিডিও যোগ হয়নি", subscribe: "চ্যানেল সাবস্ক্রাইব করুন" },
  search: { title: "খুঁজুন", for: (query: string) => `"${query}" খুঁজে যা পাওয়া গেল`, products: "পণ্য", guides: "গাইড", videos: "ভিডিও", none: "কিছু মেলেনি", noneText: "ছোট শব্দ দিয়ে চেষ্টা করুন, যেমন \"দানা\" বা \"হাঁড়ি\"।", start: "কী খুঁজছেন লিখুন" },
  contact: { title: "যোগাযোগ", text: "পণ্য, অর্ডার বা পাখি নিয়ে প্রশ্ন থাকলে লিখুন বা ফোন করুন।", phone: "ফোন", whatsapp: "WhatsApp", email: "ইমেইল", address: "ঠিকানা", hours: "যোগাযোগের সময়", messenger: "Messenger", facebook: "Facebook", youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", none: "ফোন নম্বর শীঘ্রই যোগ হবে। এখন Facebook বা Messenger-এ লিখতে পারেন।" },
  faq: { title: "সাধারণ প্রশ্ন", more: "উত্তর পাননি?", ask: "আমাদের লিখুন" },
  errors: { notFound: "এই পাতাটি নেই", notFoundText: "ঠিকানায় ভুল থাকতে পারে, অথবা পাতাটি সরানো হয়েছে।", server: "কিছু একটা সমস্যা হয়েছে", serverText: "আমাদের দিক থেকে সমস্যা। একটু পরে আবার চেষ্টা করুন।", offline: "ইন্টারনেট সংযোগ নেই মনে হচ্ছে। সংযোগ দেখে আবার চেষ্টা করুন।" },
};

export type Dict = typeof bn;
