# ভবিষ্যৎ উন্নয়ন ম্যানুয়াল

পরে যে ডেভেলপার বা AI agent কাজ করবেন, তাঁর জন্য। আগে [টেকনিক্যাল ম্যানুয়াল](04-technical-manual.md) আর মূল ফোল্ডারের `AGENTS.md` পড়ে নিন।

## সূচি

- [১. কাজের নিয়ম](#f1)
- [২. AI agent-কে দিয়ে কাজ করানো](#f2)
- [৩. নতুন feature](#f3)
- [৪. পণ্যে নতুন ঘর](#f4)
- [৫. নতুন পেমেন্ট পদ্ধতি](#f5)
- [৬. কুরিয়ার যুক্ত করা](#f6)
- [৭. নতুন ভাষা](#f7)
- [৮. গাইড ও হোমপেজ বাড়ানো](#f8)
- [৯. ডিজাইন বদলানো](#f9)
- [১০. Dependency হালনাগাদ](#f10)
- [১১. ভুল ঠিক করা](#f11)
- [১২. নতুন নোটিফিকেশন চ্যানেল](#f12)
- [১৩. মালিকের অনুমতি ছাড়া যা বদলানো যাবে না](#f13)
- [১৪. পরে করার মতো কাজ](#f14)

---

<a id="f1"></a>

## ১. কাজের নিয়ম

1. আলাদা branch-এ কাজ করুন, নাম ছোট হাতের ইংরেজিতে: `git switch -c product-brand`।
2. ছোট ধাপে বদলান, প্রতিটি ধাপে চলার মতো অবস্থা রাখুন।
3. নিয়ম লেখার জায়গা `app/server/services`। Route-এ SQL লিখবেন না, component-এ ব্যবসার নিয়ম লিখবেন না।
4. নতুন আচরণের জন্য একটি পরীক্ষা লিখুন। ভুল ঠিক করলে এমন পরীক্ষা, যা আগে ব্যর্থ হতো।
5. শেষে `npm run check`। দোকান বা ড্যাশবোর্ডের পাতা বদলালে `npm run test:e2e`-ও।
6. `CHANGELOG.md`-এ এক লাইন লিখুন।
7. `main`-এ merge মানেই আসল দোকানে চালু। মালিককে জানিয়ে করুন।

---

<a id="f2"></a>

## ২. AI agent-কে দিয়ে কাজ করানো

Claude Code বা অন্য coding agent নিজে থেকেই `AGENTS.md` বা `CLAUDE.md` পড়ে। তবু পরিষ্কার করে বলুন কী চান, কী চান না, আর কীভাবে বুঝবেন কাজ শেষ। যেমন:

```text
AGENTS.md পড়ো। পণ্যের পাতায় ঐচ্ছিক "ব্র্যান্ড" ঘর যোগ করো।
- ড্যাশবোর্ডের পণ্য ফর্মে লেখা যাবে, দোকানে থাকলে দেখাবে, না থাকলে কিছু দেখাবে না।
- দাম, স্টক বা অর্ডারের কোনো নিয়ম বদলাবে না।
- নতুন migration ফাইল যোগ করবে, পুরোনোটি বদলাবে না।
- শেষে npm run check ও npm run test:e2e চালিয়ে ফল দেখাও।
- main-এ push করবে না, আলাদা branch-এ রাখো।
```

**কাজ হাতে পেয়ে দেখুন**

- [ ] পরীক্ষাগুলো সত্যিই চালানো হয়েছে, সংখ্যাসহ ফল আছে
- [ ] পুরোনো কোনো পরীক্ষা মুছে বা শিথিল করে পাস করানো হয়নি
- [ ] নতুন কোনো পণ্যের তথ্য, দাম, উপাদান বা দাবি বানিয়ে বসায়নি
- [ ] নতুন কোনো paid সেবা বা গোপন মান কোডে ঢোকেনি
- [ ] নিজের ফোনে পাতাটি একবার খুলে দেখেছেন

Agent-কে Cloudflare বা GitHub-এর পাসওয়ার্ড দেবেন না।

---

<a id="f3"></a>

## ৩. নতুন feature

উদাহরণ ধরে ভাবুন, "কুপন কোড":

1. **তথ্য**: নতুন টেবিল বা কলাম লাগবে? `migrations/000N_নাম.sql` লিখুন। সীমা ও নিয়ম `CHECK` বা `UNIQUE` দিয়ে ডেটাবেজেই বসান।
2. **নিয়ম**: `app/server/services/coupons.server.ts`। একসঙ্গে কয়েকটি বদল হলে `db.batch([...])`।
3. **যাচাই**: ফর্মের schema `app/core`-এ, Zod দিয়ে।
4. **দোকান**: `app/routes/store`-এ loader বা action, তারপর পাতা।
5. **ড্যাশবোর্ড**: `app/routes/admin`-এ নতুন ফাইল, `app/routes.ts`-এর `admin` অংশের **ভেতরে** যোগ, উপরে `export const middleware = [requireArea("…")]`, আর মেনু `app/components/admin/shell.tsx`-এ।
6. **লেখা**: দোকানের সব কথা `app/i18n/bn.ts` ও `en.ts`-এ। একটিতে না দিলে TypeScript ধরিয়ে দেয়।
7. **ব্যাকআপ**: নতুন টেবিলে ব্যবসার তথ্য থাকলে `BACKUP_TABLES` (`maintenance.server.ts`) ও `ORDER` (`scripts/restore-backup.ts`)-এ নাম যোগ করুন। একটি পরীক্ষা এটি মনে করিয়ে দেবে।
8. **জমা পাতা**: দোকানের বদল ড্যাশবোর্ড থেকে হলে নিজে থেকেই হালনাগাদ হয়। কাস্টমারের কাজে বদলালে service-এ `bumpContent(db)` batch-এ যোগ করুন।

**ড্যাশবোর্ড ফর্মের ধরন**: action থেকে `done("…")`, `failed("…")` বা `checkFields({...})` ফেরত দিন, আর UI-তে `ActionForm` ব্যবহার করুন (`app/components/admin/parts.tsx`)। ভুল ঘরের পাশে, সফলতা নিচে ভেসে ওঠে। উদাহরণ হিসেবে `faqs.tsx` সবচেয়ে ছোট।

---

<a id="f4"></a>

## ৪. পণ্যে নতুন ঘর

উদাহরণ: ঐচ্ছিক "ব্র্যান্ড"। এই ধাপগুলো একটি আলাদা কপিতে করে পরীক্ষা করা হয়েছে, সব পরীক্ষা পাস করেছে।

1. `migrations/0003_product_brand.sql`

   ```sql
   ALTER TABLE products ADD COLUMN brand TEXT NOT NULL DEFAULT '';
   ```

2. `app/server/services/catalog.server.ts`: `ProductRow`-এ `brand: string;`
3. `app/server/services/products.server.ts`: `ProductInput`-এ `brand: string;`, `saveProduct`-এর `values`-এ `brand: input.brand`, `duplicateProduct`-এ `brand: product.brand`
4. `app/routes/admin/product.tsx`: `BLANK`-এ `brand: ""`, `schema`-তে `brand: optionalLine("ব্র্যান্ড", 80)`, ফর্মে

   ```tsx
   <TextField label="ব্র্যান্ড" name="brand" defaultValue={product.brand} error={errors.brand} />
   ```

5. `app/i18n/bn.ts` ও `en.ts`: `product`-এ `brand`
6. `app/routes/store/product.tsx`: থাকলে দেখান

   ```tsx
   {product.brand && <Detail title={t.product.brand}><p>{product.brand}</p></Detail>}
   ```

7. `npx tsc --noEmit` চালান। CSV import (`import.server.ts`), নমুনা তথ্য (`scripts/demo-data.ts`) ও পরীক্ষার সাহায্যকারীতে (`tests/integration/helpers.ts`) কোথায় যোগ করতে হবে দেখিয়ে দেবে।

**ঐচ্ছিক**

- CSV-তেও চাইলে: `IMPORT_COLUMNS` ও `SAMPLE_ROWS` (`app/core/import-columns.ts`), `planImport` ও `exportProducts`। তারপর `npm run templates`।
- খোঁজায় চাইলে: `search.server.ts`-এর পণ্যের লেখায় যোগ করে `SEARCH_VERSION` এক বাড়ান।

**ঘরটি যদি এমন তথ্য হয় যা ভুল হলে ক্ষতি**, যেমন মেয়াদ, উপাদান, কার জন্য উপযুক্ত: `ingredients_verified`-এর মতো একটি "মিলিয়ে দেখেছি" কলামও রাখুন, আর `getProduct`-এ যাচাই না হলে মুছে দিন, যাতে browser পর্যন্তই না যায়।

---

<a id="f5"></a>

## ৫. নতুন পেমেন্ট পদ্ধতি

### Rocket বা Upay-এর মতো, হাতে মেলানো

শুধু একটি migration:

```sql
INSERT INTO payment_methods (code, kind, name_bn, name_en, requires_reference, is_enabled, sort_order)
VALUES ('rocket', 'manual', 'Rocket', 'Rocket', 1, 0, 40);
```

বাকি সব (সেটিংসের ঘর, চেকআউট, Transaction ID, যাচাই) নিজে থেকেই আসে। মালিক ড্যাশবোর্ড থেকে নম্বর বসিয়ে চালু করবেন।

### Payment gateway (SSLCommerz, bKash Checkout ইত্যাদি)

**মালিকের লিখিত অনুমতি ছাড়া শুরু করবেন না**: চুক্তি, ফি আর merchant অ্যাকাউন্ট লাগে।

`payment_methods.kind = 'gateway'` আগে থেকেই রাখা আছে, এখন চেকআউটে লুকানো থাকে। যোগ করতে:

1. নতুন service, যেমন `app/server/services/gateway-sslcommerz.server.ts`: payment session বানানো, আর provider-এর server-কে জিজ্ঞেস করে লেনদেন যাচাই।
2. চাবিগুলো Secret হিসেবে, `Env`-এ ঐচ্ছিক ঘর। না থাকলে পদ্ধতিটি চেকআউটে দেখাবে না।
3. `placeOrder`-এ `gateway` আটকানো শর্ত বদলান: অর্ডার আগে তৈরি হবে `unpaid` অবস্থায়, তারপর কাস্টমার gateway-তে যাবেন।
4. ফিরে আসার পাতা ও webhook, যেমন `api/payments/:provider/webhook`। Webhook অন্য server থেকে আসে, তাই `workers/app.ts`-এর `isSameSite` পরীক্ষা শুধু ওই ঠিকানার জন্য ছাড় দিন, আর তার বদলে provider-এর signature যাচাই করুন।
5. **"পরিশোধিত" তখনই, যখন আমাদের server provider-এর কাছ থেকে নিশ্চিত হয়েছে।** Browser ফিরে এসেছে বা URL-এ `success` আছে, এটুকু প্রমাণ নয়। টাকার পরিমাণ, মুদ্রা আর অর্ডার নম্বর তিনটিই মেলান।
6. একই webhook কয়েকবার আসতে পারে। `order_payments.reference`-এর unique index-ই দ্বিতীয়টি আটকাবে, উত্তর তবু 200 দিন।
7. পরীক্ষা: সফল, ব্যর্থ, বাতিল, দুবার আসা, কম টাকা, নকল signature।

---

<a id="f6"></a>

## ৬. কুরিয়ার যুক্ত করা

এখন কুরিয়ারের নাম ও ট্র্যাকিং নম্বর হাতে লেখা হয় (`orders.courier_name`, `tracking_code`, `delivery_note`)। এভাবেই দোকান পুরো চলে, তাই API যোগ করলেও এটি বিকল্প হিসেবে রাখুন।

1. যে কুরিয়ারের সঙ্গে কাজ করেন তার merchant API-র সবশেষ ডকুমেন্ট নিন। চাবি Secret-এ।
2. `app/server/services/courier.server.ts`-এ একটি ছোট interface:

   ```ts
   interface Courier {
     id: string;
     isReady: (env: Env) => boolean;
     createParcel: (env: Env, order: OrderDetail) => Promise<{ trackingCode: string }>;
   }
   ```

3. অর্ডারের পাতায় "কুরিয়ারে পাঠান" বোতাম। মালিক চাপলে তবেই পার্সেল তৈরি হবে, নিজে থেকে নয়। কারণ এতে টাকা খরচ হয়।
4. সফল হলে `saveCourier`, ব্যর্থ হলে `failed("…")`। কুরিয়ারের সমস্যায় অর্ডার যেন আটকে না যায়।
5. কুরিয়ারের জেলা-থানার তালিকা আলাদা হতে পারে। `app/core/districts.ts`-এর সঙ্গে মেলানোর একটি তালিকা লাগবে।
6. অবস্থা নিজে থেকে আনতে চাইলে `runHourly`-তে একটি ধাপ, আর `changeStatus` দিয়েই ধাপ বদলান, সরাসরি SQL দিয়ে নয়। তাহলে স্টক, হিসাব ও ইতিহাস ঠিক থাকে।

---

<a id="f7"></a>

## ৭. নতুন ভাষা

এখন বাংলা মূল, ইংরেজি ঐচ্ছিক। তৃতীয় ভাষা, যেমন আরবি (`ar`):

1. `app/core/lang.ts`: `LANGS`-এ যোগ, `localPath` ও `stripLang` সাধারণ করুন যাতে যেকোনো prefix চেনে।
2. `app/i18n/ar.ts`: `Dict` type মেনে। TypeScript বাদ পড়া লেখা ধরিয়ে দেবে।
3. `routes/store/layout.tsx`-এ ভাষা চেনা, `app/seo.ts`-এ `hreflang` ও `og:locale`।
4. ডেটাবেজের লেখা এখন `_bn` ও `_en` কলামে। তৃতীয় ভাষা হলে কলাম না বাড়িয়ে আলাদা `translations` টেবিল (`table`, `row_id`, `field`, `lang`, `value`) ভালো। তখন `pick()`-ও বদলাবে।
5. `formatNumber`, `formatDate`, `formatPhone`-এ নতুন ভাষার নিয়ম।
6. আরবির মতো ডান থেকে বাঁয়ে লেখা ভাষায় `<html dir="rtl">` আর CSS-এর `left`/`right` বদলে `start`/`end` লাগবে।

শুধু ইংরেজি বন্ধ রাখতে কোড লাগে না: সেটিংস, ওয়েবসাইট ও Google, "ইংরেজি পাতা চালু"।

---

<a id="f8"></a>

## ৮. গাইড ও হোমপেজ বাড়ানো

**লেখার নতুন ব্লক** (যেমন ছবির গ্যালারি)

1. `app/core/markdown.ts`: `Block` type-এ নতুন ধরন, `parseMarkdown`-এ চেনার নিয়ম। এখনকার নিজস্ব ব্লক: `@[video](লিংক)`, `@[product](slug)`, `> [!info]`, `> [!warning]`, `> [!danger]`।
2. `app/components/store/markdown.tsx`-এর `BlockView`-এ দেখানো।
3. `app/components/admin/editor.tsx`-এ বোতাম।
4. `tests/unit/markdown.test.ts`-এ পরীক্ষা, ভুল বা ক্ষতিকর লেখাসহ।

Parser কখনো কাঁচা HTML ফেরত দেয় না। এই নিয়ম ভাঙবেন না, `dangerouslySetInnerHTML`-ও নয়।

**হোমপেজের নতুন অংশ**

1. Migration-এ `INSERT INTO home_sections (type, …)`।
2. `HOME_SECTIONS` (`content.server.ts`)-এ নাম, `ABOUT` (`routes/admin/homepage.tsx`)-এ পরিচয়।
3. `routes/store/home.tsx`-এর loader-এ তথ্য, আর component-এ দেখানো। খালি থাকলে অংশটি লুকাবে।

**লেখার নতুন ধরন** (গাইড ও ব্লগের বাইরে): `articles.kind`-এর `CHECK` বদলাতে SQLite-এ টেবিল নতুন করে বানাতে হয়। তার আগে ভাবুন, একটি নতুন "বিষয়" (topic) দিয়েই কাজ হয় কি না।

**পাখির স্বাস্থ্যের লেখা**: সূত্র দিন, `review_status` রাখুন `needs_review`। যাচাই শুধু মালিক বা ভেটেরিনারিয়ান করবেন, কোড বা AI নয়।

---

<a id="f9"></a>

## ৯. ডিজাইন বদলানো

- রং, ফন্ট, কোণের গোলভাব: `app/app.css`-এর `@theme` অংশ। এক জায়গায় বদলালে সব জায়গায় বদলায়।
- বোতাম, ঘর, নোটিশ: `app/components/ui.tsx`।
- দোকানের মাথা, পা, মেনু: `app/components/store/chrome.tsx`।
- আঁকা পাখি ও হাঁড়ি: `app/components/art/birds.tsx`। এগুলো এই প্রকল্পের জন্যই আঁকা।
- লোগো: কোড নয়, ড্যাশবোর্ডের সেটিংস থেকে।

**যা ধরে রাখবেন**

- লেখা ও পেছনের রঙের পার্থক্য অন্তত ৪.৫:১। `npm run test:e2e` এটি মাপে।
- ফোনে আঙুলের চাপের জায়গা অন্তত ৪৪ পিক্সেল।
- হলুদ বোতাম শুধু পাতার সবচেয়ে জরুরি কাজে।
- ৩২০ পিক্সেল চওড়া ফোনেও পাশে সরে না।
- বাংলা যুক্তাক্ষর কাটে না, তাই `line-height` খুব কমাবেন না।

ড্যাশবোর্ডের চেহারা বদলালে ম্যানুয়ালের ছবি নতুন করে তুলুন: `npm run manuals:pictures`, তারপর `npm run manuals:pdf`।

---

<a id="f10"></a>

## ১০. Dependency হালনাগাদ

**মাসে একবার, এক branch-এ**

```bash
npm outdated
npm update                 # শুধু ছোট হালনাগাদ (minor, patch)
npm audit
npm run check && npm run test:e2e && npm run deploy:check
```

সব ঠিক থাকলে `package.json` ও `package-lock.json` দুটোই commit করুন। Lockfile বাদ দিলে Cloudflare-এ build ব্যর্থ হবে।

**বড় সংস্করণ (major)**: একবারে একটি, আগে তার changelog পড়ে। আলাদা commit-এ।

**এই প্রকল্পে বিশেষ সতর্কতা**

| Package | কেন সাবধান |
| --- | --- |
| `@cloudflare/vite-plugin` | **2.x-এ তুলবেন না** যতক্ষণ Wrangler দিয়ে deploy হচ্ছে। 2.x `wrangler.jsonc` পড়ে না, `cloudflare.config.ts` লাগে |
| `wrangler` | নির্দিষ্ট সংস্করণে আটকানো। তুললে `npm run deploy:check` আর Preview deploy দিয়ে দেখুন |
| `react-router`, `@react-router/dev` | একসঙ্গে, একই সংস্করণে |
| `react`, `react-dom` | একসঙ্গে |
| `overrides.ws` | Cloudflare-এর টুল নতুন `ws` নিলে এটি সরিয়ে `npm audit` দেখুন |
| `compatibility_date` | বছরে এক-দুবার, Cloudflare-এর compatibility flags পাতা পড়ে। তারিখ বদলালে runtime-এর আচরণ বদলাতে পারে |
| Node.js | `.node-version` আর `package.json`-এর `engines` একসঙ্গে |

**Cloudflare-এর নতুন `cf` টুল**: ডিসেম্বর ২০২৬ থেকে Cloudflare এটিকেই মূল command-line টুল হিসেবে সুপারিশ করছে। Wrangler এখনো চলে ও দেখাশোনা হয়। যেতে চাইলে আলাদা branch-এ `npx cf migrate --dry-run` দিয়ে কী বদলাবে দেখুন, তারপর Vite plugin 2.x, `cloudflare.config.ts` আর Workers Builds-এর Deploy command একসঙ্গে বদলান, আর [Cloudflare ম্যানুয়াল](03-cloudflare-manual.md) হালনাগাদ করুন।

---

<a id="f11"></a>

## ১১. ভুল ঠিক করা

1. **আগে দেখুন**: `npm run demo` আর `npm run dev` দিয়ে নিজের কম্পিউটারে একই ভুল আনুন। আসল দোকানের তথ্য কপি করে আনবেন না, ওতে কাস্টমারের ঠিকানা আছে।
2. **Log**: আসল দোকানের ভুল হলে Cloudflare-এ Worker-এর **Observability**। `Route failed: /ঠিকানা` লেখার নিচে কোডের জায়গা থাকে।
3. **ব্যর্থ পরীক্ষা লিখুন**, তারপর কোড ঠিক করুন।
4. `npm run check`, দরকার হলে `test:e2e`।
5. ভুলটি অন্য কোথাও একইভাবে আছে কি না খুঁজুন।

| লক্ষণ | আগে যেখানে দেখবেন |
| --- | --- |
| মোট বা চার্জ ভুল | `cart.server.ts` (`quoteCart`), `orders.server.ts` (`placeOrder`), `core/delivery.ts` |
| স্টক মিলছে না | `inventory_movements`, `changeStatus` |
| বদল দোকানে দেখা যায় না | `content_version` বাড়ছে কি না (`workers/app.ts`, `edge-cache.server.ts`) |
| খোঁজায় আসে না | `search_text`, `core/text.ts` |
| ফর্ম 403 দেয় | `isSameSite`, proxy বা অন্য ডোমেইন থেকে পাঠানো |
| script চলে না, console-এ CSP | নতুন script-এ nonce নেই, বা বাইরের ঠিকানা (`http.server.ts`) |
| D1 "too many SQL variables" | এক statement-এ ১০০টির বেশি bound মান |
| D1 "LIKE or GLOB pattern too complex" | `LIKE`-এর বদলে `INSTR` |

আসল দোকানে এখনই সমস্যা হলে আগে **Rollback**, পরে ঠিক করা।

---

<a id="f12"></a>

## ১২. নতুন নোটিফিকেশন চ্যানেল

`app/server/services/notifications.server.ts`-এ `Channel` নামে একটি ছোট গঠন আছে। Email বা SMS যোগ করতে `telegram`-এর মতো আরেকটি object লিখে `CHANNELS`-এ দিন:

- `isReady`: চাবি ও সেটিংস আছে কি না।
- `send`: পাঠানো। ব্যর্থ হলে error ছুড়বে, বাকিটা (পাঁচবার চেষ্টা, একবারের বেশি না পাঠানো) আগে থেকেই আছে।

`safeError`-এ নতুন চ্যানেলের error-এর নিরাপদ রূপ যোগ করুন, যাতে চাবি কোথাও না লেখা হয়। SMS ও email সাধারণত paid, তাই মালিকের অনুমতি নিন। কাস্টমারকে নিজে থেকে মেসেজ পাঠাতে চাইলে তাঁর সম্মতির ব্যবস্থাও লাগবে।

---

<a id="f13"></a>

## ১৩. মালিকের অনুমতি ছাড়া যা বদলানো যাবে না

1. দাম, ছাড়, ডেলিভারি চার্জ, সর্বনিম্ন অর্ডার, স্টক, বা এগুলোর হিসাবের নিয়ম।
2. "মোট হিসাব শুধু server-এ" নিয়ম।
3. পেমেন্ট "পরিশোধিত" হওয়ার শর্ত। হাতে মেলানো ছাড়া নিজে থেকে গ্রহণ নয়।
4. অর্ডারের ধাপ, আর বাতিল-ফেরতে স্টকের আচরণ।
5. উপাদান, ব্যবহারবিধি, পাখির উপযোগিতা "যাচাই না হলে লুকানো" নিয়ম।
6. পাখির স্বাস্থ্যের লেখা, বিশেষ করে ওষুধ, মাত্রা, চিকিৎসা।
7. জীবিত পাখি বিক্রির কোনো অংশ। আইনি অনুমতির বিষয় আছে, [মালিকের সিদ্ধান্তের তালিকা](06-owner-decisions.md) দেখুন।
8. অর্ডার দেখার গোপনীয়তা, কাস্টমারের তথ্য কত দিন থাকবে, কে কী দেখবেন।
9. ফেরত নীতি, ডেলিভারির সময়, শর্তাবলি।
10. Paid সেবা, নতুন বাইরের সেবা, বা কাস্টমারের তথ্য বাইরে পাঠানো।
11. প্রকাশিত পাতার ঠিকানা (slug)। Google ও Facebook-এ দেওয়া লিংক ভেঙে যায়।
12. বাংলা মূল ভাষা।

---

<a id="f14"></a>

## ১৪. পরে করার মতো কাজ

এগুলো এখন নেই। দরকার বুঝে মালিক ঠিক করবেন।

- কুপন কোড, আর নির্দিষ্ট সময়ের ছাড়
- স্টক এলে জানানোর অনুরোধ
- কুরিয়ারের API ও নিজে থেকে অবস্থা আনা
- Payment gateway
- ব্যাকআপ নিজে থেকে নির্দিষ্ট জায়গায় জমা
- ক্রয়মূল্য ও লাভের হিসাব
- ভিডিও থেকে সরাসরি "এই পণ্যগুলো একসঙ্গে কিনুন"
