# টেকনিক্যাল ম্যানুয়াল

ডেভেলপার বা AI agent-এর জন্য। দোকান চালাতে এটি লাগে না।

## সূচি

- [১. সংক্ষেপে](#t1)
- [২. গঠন](#t2)
- [৩. ফোল্ডার](#t3)
- [৪. ডেটাবেজ](#t4)
- [৫. API ও route](#t5)
- [৬. সাইন ইন, দায়িত্ব ও নিরাপত্তা](#t6)
- [৭. পরীক্ষা চালানো](#t7)
- [৮. ব্যাকআপ ও পুনরুদ্ধার](#t8)
- [৯. দেখাশোনা](#t9)
- [১০. নিজের কম্পিউটারে চালানো](#t10)
- [১১. গতি ও SEO](#t11)
- [১২. জেনে রাখার মতো সিদ্ধান্ত](#t12)

---

<a id="t1"></a>

## ১. সংক্ষেপে

| বিষয় | যা ব্যবহার হয়েছে |
| --- | --- |
| ভাষা | TypeScript (strict) |
| UI | React 19, React Router 8 framework mode, server-side rendering |
| CSS | Tailwind CSS 4, `app/app.css`-এ design token |
| Runtime | Cloudflare Workers, একটিই Worker |
| ডেটাবেজ | Cloudflare D1 (SQLite), ORM ছাড়া সরাসরি SQL |
| ছবি | R2, না থাকলে D1 |
| যাচাই | Zod 4, সব ফর্ম server-এ |
| পরীক্ষা | Vitest (unit, integration), Playwright (browser), axe (accessibility) |
| Build | Vite 8, `@cloudflare/vite-plugin` 1.x, Wrangler 4 |

বাইরের কোনো paid সেবা লাগে না। Telegram ও YouTube Data API ঐচ্ছিক।

---

<a id="t2"></a>

## ২. গঠন

<img src="images/architecture.svg" width="760" alt="পুরো ব্যবস্থার গঠন">

**একটি request যেভাবে যায়** (`workers/app.ts`)

1. Static ফাইল (`build/client`) হলে Cloudflare সরাসরি পাঠায়, Worker চলে না।
2. `isSameSite`: GET ছাড়া অন্য request এই সাইট থেকে শুরু না হলে 403।
3. `/media/…` হলে edge cache, তারপর R2 বা D1 থেকে ছবি।
4. `ensureSchema`: Worker instance-এ একবার, বাকি migration বসায়।
5. সবার জন্য একই এমন পাতা হলে জমা কপি থেকে, অথবা `If-None-Match` মিললে 304।
6. React Router: middleware (সেশন, দায়িত্ব), loader বা action, তারপর SSR।
7. Service (`app/server/services`) সব নিয়ম ও SQL রাখে। Route শুধু ফর্ম পড়ে, service ডাকে, পাতা দেখায়।
8. নিরাপত্তার header বসে, পাতা জমা হয়।

**স্তর**: `routes` → `services` → `Db` → D1। `app/core` বিশুদ্ধ function, browser ও server দুই জায়গায় চলে, কিছু import করে না server থেকে। `*.server.ts` ফাইল কখনো browser bundle-এ যায় না, Vite আটকে দেয়।

---

<a id="t3"></a>

## ৩. ফোল্ডার

```text
birds-of-village/
├── workers/app.ts            Worker-এর শুরু: request ও প্রতি ঘণ্টার কাজ
├── app/
│   ├── routes.ts             সব ঠিকানার তালিকা
│   ├── root.tsx              HTML-এর খোলস, শেষ ভরসার error পাতা
│   ├── entry.server.tsx      SSR, entry.client.tsx browser-এ চালু
│   ├── app.css               রং, ফন্ট, মাপ (design token)
│   ├── seo.ts                title, Open Graph, structured data
│   ├── core/                 দাম, তারিখ, ফোন, কার্ট, CSV, Markdown, ধাপের নিয়ম
│   ├── i18n/                 bn.ts, en.ts: দোকানের সব লেখা
│   ├── server/
│   │   ├── context.server.ts Env, App, requireArea
│   │   ├── db.server.ts      D1-এর পাতলা মোড়ক
│   │   ├── migrate.server.ts migration বসানো
│   │   ├── edge-cache.server.ts, http.server.ts, crypto.server.ts
│   │   ├── outcome.server.ts dashboard ফর্মের উত্তর: done, failed, checkFields
│   │   └── services/         ব্যবসার সব নিয়ম, বিষয় ধরে ভাগ
│   ├── components/
│   │   ├── ui.tsx, toast.tsx বোতাম, ঘর, নোটিশ
│   │   ├── store/            দোকানের অংশ
│   │   ├── admin/            dashboard-এর অংশ (parts.tsx আগে দেখুন)
│   │   └── art/              আঁকা পাখি ও পণ্য (SVG)
│   └── routes/
│       ├── store/            কাস্টমারের পাতা
│       ├── admin/            মালিকের পাতা
│       └── system/           sitemap, robots, health
├── migrations/               0001 গঠন, 0002 শুরুর লেখা
├── public/                   আইকন, শেয়ারের ছবি, _headers
├── scripts/                  demo, e2e server, CSV template, backup ফেরানো, manual
├── templates/                পণ্যের CSV
├── tests/                    unit, integration, e2e
├── docs/                     এই ম্যানুয়াল, ছবি ও PDF
└── wrangler.jsonc            Cloudflare-এর সেটিংস
```

---

<a id="t4"></a>

## ৪. ডেটাবেজ

<img src="images/database.svg" width="760" alt="ডেটাবেজের মূল অংশ">

**সব টেবিলে একই নিয়ম**

- টাকা পূর্ণসংখ্যা টাকা (INTEGER), কোথাও ভগ্নাংশ নেই।
- সময় Unix milliseconds, UTC। দেখানোর সময় Asia/Dhaka (UTC+6)।
- হ্যাঁ-না 0 বা 1, `CHECK` সহ।
- `_bn` আবশ্যিক, `_en` ঐচ্ছিক। ফাঁকা হলে বাংলা দেখায়।

| ভাগ | টেবিল |
| --- | --- |
| ব্যবস্থা | `meta`, `settings`, `rate_limits`, `d1_migrations` |
| দল ও রেকর্ড | `admin_users`, `admin_sessions`, `audit_logs` |
| ছবি | `media`, `media_blobs` (R2 না থাকলে ছবির তথ্য এখানে) |
| পণ্য | `categories`, `species`, `products`, `product_variants`, `product_images`, `product_species`, `product_related`, `product_videos` |
| স্টক | `inventory_movements` |
| ডেলিভারি ও পেমেন্ট | `delivery_zones`, `delivery_zone_districts`, `payment_methods` |
| অর্ডার | `customers`, `orders`, `order_items`, `order_events`, `order_payments`, `order_access`, `reviews` |
| লেখা | `topics`, `articles`, `article_products`, `article_videos`, `videos`, `faqs`, `pages`, `banners`, `announcements`, `home_sections`, `message_templates` |
| খবর | `notifications`, `notification_deliveries` |

পুরো গঠন মন্তব্যসহ `migrations/0001_schema.sql`-এ।

**ডেটাবেজ নিজেই যা আটকায়** (শুধু কোডের উপর ভরসা নয়)

| নিয়ম | কীভাবে |
| --- | --- |
| স্টক শূন্যের নিচে যায় না, তাই শেষ প্যাকেট দুবার বিক্রি হয় না | `CHECK (stock_qty >= 0)` |
| মোট = পণ্যের দাম - ছাড় + ডেলিভারি | `total_matches_parts` |
| লাইনের মোট = দর × পরিমাণ | `line_total_matches` |
| একই ফর্ম দুবার পাঠালে একটিই অর্ডার | `orders.idempotency_key UNIQUE` |
| একই অর্ডারের স্টক দুবার কমে বা ফেরে না | `ux_inventory_once_per_order` |
| এক Transaction ID এক অর্ডারেই | `ux_order_payments_reference` |
| মতামত শুধু সত্যিকারের অর্ডার থেকে | `UNIQUE (order_id, product_id)` আর foreign key |

একসঙ্গে কয়েকটি বদল সব সময় `db.batch([...])` দিয়ে হয়। D1-এ এটি একটি transaction: একটি ব্যর্থ হলে সব ফেরত।

**Migration**

- Worker নিজেই `migrations/*.sql` বহন করে, প্রথম request-এ বাকিগুলো বসায়। কারণ Workers Builds-এর নিজে তৈরি token-এর D1 বদলানোর অনুমতি থাকে না।
- হিসাব রাখে Wrangler-এর নিজের `d1_migrations` টেবিলেই, তাই হাতে `wrangler d1 migrations apply` চালালেও সমস্যা নেই।
- **চালু হয়ে যাওয়া ফাইল কখনো বদলাবেন না।** নতুন নম্বরের ফাইল যোগ করুন।
- Deploy-এর সময় কিছুক্ষণ পুরোনো ও নতুন কোড একসঙ্গে চলে, Rollback-ও হতে পারে। তাই আগে কলাম যোগ করুন, পুরোনো কলাম মুছুন পরের কোনো সংস্করণে।

**খোঁজা**: `products`, `articles` ও `videos`-এ `search_text` কলাম আছে। এতে কাছাকাছি শোনায় এমন বাংলা অক্ষর এক করে রাখা হয় (`ঁ` বাদ, `ী` ও `ি` এক, `শ ষ স` এক)। তাই "হাড়ি" লিখলেও "হাঁড়ি" মেলে। নিয়ম `app/core/text.ts`-এ। বদলালে `app/server/services/search.server.ts`-এর `SEARCH_VERSION` এক বাড়ান, লেখাগুলো নিজে থেকে নতুন করে তৈরি হবে।

---

<a id="t5"></a>

## ৫. API ও route

আলাদা REST API নেই। প্রতিটি পাতার GET (loader) আর POST (action) একই ঠিকানায়। ফর্ম সাধারণ HTML form (`application/x-www-form-urlencoded` বা `multipart/form-data`), তাই JavaScript ছাড়াও দোকান চলে। React Router নিজে একই ঠিকানার শেষে `.data` যোগ করে শুধু তথ্য আনে, একই পাহারার ভেতর দিয়ে।

### সবার জন্য

বাংলা ঠিকানায় কোনো prefix নেই, ইংরেজি `/en`-এর নিচে।

| ঠিকানা | কাজ |
| --- | --- |
| `GET /` | হোমপেজ |
| `GET /shop`, `/shop/:category` | তালিকা। `q`, `bird`, `sort` (`new`, `price_low`, `price_high`), `stock=1`, `sale=1`, `page` |
| `GET /product/:slug` | পণ্য |
| `GET /guides`, `/guides/:slug`, `/blog`, `/blog/:slug` | লেখা। তালিকায় `q`, `topic`, `page` |
| `GET /videos`, `/videos/:id` | ভিডিও। `q`, `topic`, `page` |
| `GET /search?q=` | পণ্য, গাইড ও ভিডিও একসঙ্গে |
| `GET /faq`, `/contact`, `/p/:slug` | তথ্যের পাতা |
| `GET /cart`, `POST /cart` | কার্ট। `intent` = `add`, `set`, `remove`; `variant`, `qty` |
| `GET /checkout`, `POST /checkout` | অর্ডার দেওয়া (নিচে) |
| `GET /order/:orderNo` | নিজের অর্ডার। সঠিক cookie ছাড়া `/track`-এ পাঠায় |
| `POST /order/:orderNo` | `intent=review` (`product`, `rating`, `body`), নইলে পেমেন্টের তথ্য (`sender`, `reference`) |
| `POST /track` | `order` ও `phone` মিললে cookie দিয়ে অর্ডারের পাতায় |
| `GET /media/:file` | ছবি, এক বছরের cache |
| `GET /sitemap.xml`, `/robots.txt` | Google-এর জন্য |
| `GET /api/health` | `{ ok, database, pictures, environment }`। সমস্যা হলে 503 |

**`POST /checkout`-এর ঘর**: `name`, `phone`, `district`, `area`, `address`, `note`, `payment`, `sender`, `reference`, `key` (পাতাপ্রতি একবার তৈরি UUID), `shown_total` (কাস্টমার যে মোট দেখেছেন)। পণ্য আসে cart cookie থেকে, দাম **কখনো ফর্ম থেকে নেওয়া হয় না**।

Server নিজে দাম, ছাড়, স্টক ও ডেলিভারি চার্জ হিসাব করে। `shown_total`-এর সঙ্গে না মিললে অর্ডার না নিয়ে নতুন হিসাব দেখায় (`problem: "changed"`)।

| উত্তর | মানে |
| --- | --- |
| 302 `/order/BV-…?new=1` | অর্ডার হয়েছে |
| 400 `problem: "check"` | ঘরে ভুল, `errors`-এ কোনটি |
| 400 `changed`, `empty`, `closed`, `min_order`, `no_delivery`, `bad_payment`, `reference_needed`, `reference_used`, `failed` | অর্ডার হয়নি, কারণ |
| 429 `slow_down` | অল্প সময়ে অনেকবার |

### ড্যাশবোর্ড

সবার আগে `routes/admin/layout.tsx`-এর middleware সেশন দেখে, তারপর প্রতিটি route-এ `requireArea("…")`। সেশন না থাকলে 302 `/admin/login`, দায়িত্ব না থাকলে 403।

| ঠিকানা (`/admin/…`) | Area | POST-এর `intent` |
| --- | --- | --- |
| (ড্যাশবোর্ড), `badges`, `notifications`, `account` | `dashboard` | `read`; `password`, `end-others` |
| `orders`, `orders/print`, `orders/export` | `orders` | `ids[]` ও `to`: একসঙ্গে ধাপ বদল |
| `orders/new` | `orders` | `create` |
| `orders/:orderNo` | `orders` | `status`, `note`, `courier`, `edit`; `payments` area-ও লাগে: `review-payment`, `record-payment`, `refund` |
| `payments` | `payments` | `review` |
| `customers`, `customers/:id` | `customers` | `save`, `forget` |
| `products`, `products/new`, `products/:id` | `catalog` | `job` ও `ids[]`: একসঙ্গে; `save`, `duplicate`, `delete` |
| `products/import`, `products/import/part`, `products/export`, `products/template` | `catalog` | CSV ফাইল; `csv` |
| `categories`, `species`, `topics` | `catalog` | `save`, `move`, `delete` |
| `inventory`, `inventory/history` | `inventory` | `adjust` |
| `homepage`, `banners`, `announcements`, `faqs` | `content` | `save`, `move`, `delete` (যেখানে খাটে) |
| `articles`, `articles/new`, `articles/:id`, `pages`, `pages/:slug` | `content` | `save`, `delete` |
| `videos` | `content` | `save`, `delete`, `title`, `sync`, `sync-settings` |
| `reviews`, `media` | `content` | `status`; `delete` |
| `media/upload` | `catalog`, `content` বা `settings` | `files` (১ থেকে ৪টি মাপ), `alt` |
| `settings`, `settings/delivery`, `/payments`, `/notifications`, `/messages`, `/website` | `settings` | `save`, `delete`, `test` |
| `team` | `team` | `add`, `update` |
| `audit` | `audit` | |
| `backup`, `backup/part`, `backup/download` | `backup` | |

সেভের উত্তর সব জায়গায় একই ধরনের: `{ ok, message, errors }` (`app/server/outcome.server.ts`)। ব্যর্থ হলে status 400, কারণ `/admin`-এর নিচে সফল POST মানেই দোকানের জমা পাতা পুরোনো ধরা হয়।

`/admin/login`, `/admin/setup` ও `/admin/logout` middleware-এর বাইরে। **নতুন কোনো admin route `app/routes.ts`-এর `admin` অংশের বাইরে লিখবেন না।** `tests/e2e/5-safety.spec.ts` ওই তালিকার প্রতিটি ঠিকানা সাইন ইন ছাড়া চেষ্টা করে দেখে।

---

<a id="t6"></a>

## ৬. সাইন ইন, দায়িত্ব ও নিরাপত্তা

**প্রথম মালিক**: কোনো default পাসওয়ার্ড নেই। `ADMIN_SETUP_TOKEN` (অন্তত ১৬ অক্ষর) না থাকলে `/admin/setup` কিছুই করে না। `.env.example`-এর নমুনা মানটি সবাই পড়তে পারে, তাই সেটি শুধু localhost-এ চলে। প্রতিটি token একবার খাটে, তার hash `meta`-তে থাকে। একই পথ দিয়ে পাসওয়ার্ড উদ্ধারও হয়।

**পাসওয়ার্ড**: PBKDF2-SHA256, ১,০০,০০০ round, আলাদা salt। Workers-এ এটিই সর্বোচ্চ round। OWASP এর চেয়ে বেশি বলে, তাই লম্বা পাসওয়ার্ড (অন্তত ১০ অক্ষর) আর rate limit দুটোই জরুরি।

**সেশন**: ২৫৬-bit random token, ডেটাবেজে শুধু SHA-256 hash। HTTPS-এ cookie-র নাম `__Host-bov_admin`, `HttpOnly`, `Secure`, `SameSite=Lax`। মেয়াদ ১৪ দিন, ৩ দিন অব্যবহৃত থাকলে শেষ। পাসওয়ার্ড বদলালে অন্য সব সেশন বন্ধ।

**দায়িত্ব** (`app/core/permissions.ts`)

| Role | Area |
| --- | --- |
| `owner` | সব |
| `manager` | `dashboard`, `orders`, `payments`, `customers`, `catalog`, `inventory`, `content`, `settings` |
| `staff` | `dashboard`, `orders`, `customers`, `inventory` |

**কাস্টমারের অর্ডার**: অর্ডার নম্বর এলোমেলো (`BV-1234-5678`), পরপর নয়। শুধু নম্বর জানলে কিছু দেখা যায় না। Browser-এর `bov_orders` cookie-তে একটি random token থাকে, `order_access`-এ তার hash ও মেয়াদ (৯০ দিন)। অন্য ফোন থেকে দেখতে নম্বর ও ফোন দুটোই লাগে, চেষ্টার সীমা আছে।

**কোন ঝুঁকিতে কী ব্যবস্থা**

| ঝুঁকি | ব্যবস্থা |
| --- | --- |
| SQL injection | সব মান bound parameter। টেবিল ও কলামের নাম কোড থেকে, regex-এ যাচাই |
| XSS | React escape করে। মালিকের Markdown HTML তৈরি করে না। CSP-তে প্রতি পাতায় nonce |
| CSRF | `Origin` বা `Sec-Fetch-Site` না মিললে 403, সঙ্গে `SameSite=Lax` |
| পাসওয়ার্ড আন্দাজ | ১৫ মিনিটে একই email ও IP-তে ৫, এক IP-তে ২০; ঘণ্টায় এক email-এ ৩০ |
| ভুয়া অর্ডারের বন্যা | ঘণ্টায় এক ফোনে ১০, এক IP-তে ৬০ (মোবাইল নেটওয়ার্কে অনেকে এক IP ভাগ করেন), লুকানো ফাঁদ ঘর |
| ক্ষতিকর ফাইল | শুধু JPEG, PNG, WebP; ফাইলের ভেতরের header পড়ে যাচাই, মাপ ও আকারের সীমা, নিজেদের দেওয়া নাম |
| দাম বা মোট বদলে পাঠানো | server নিজে হিসাব করে |
| একসঙ্গে শেষ পণ্য কেনা | ডেটাবেজের `CHECK`, এক transaction-এ |
| গোপন মান ফাঁস | শুধু Workers Secret; log, error বা browser-এ যায় না |
| অতিরিক্ত তথ্য | কাস্টমারের পাতায় ঘর ধরে ধরে বাছাই করা তথ্য যায়, ভেতরের নোট নয় |
| Clickjacking, sniffing | `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, HSTS |

Audit log (`audit_logs`) মুছতে বা বদলাতে পারে এমন কোনো পাতা নেই। দুই বছর পর নিজে মোছে।

কোনো ব্যবস্থাই শতভাগ নিরাপদ নয়, আর এই প্রকল্পের বাইরের কোনো নিরাপত্তা নিরীক্ষা হয়নি। Dependency হালনাগাদ রাখুন, আর মালিকের Cloudflare ও GitHub অ্যাকাউন্টে দুই ধাপের যাচাই চালু রাখুন।

---

<a id="t7"></a>

## ৭. পরীক্ষা চালানো

```bash
npm run check          # typecheck + unit ও integration পরীক্ষা + production build
npm test               # শুধু unit ও integration
npm run test:e2e       # আসল browser-এ পুরো পথ
npm run deploy:check   # deploy-এর মহড়া, কিছু আপলোড হয় না
```

- **Unit** (`tests/unit`): দাম, তারিখ, ফোন, CSV, Markdown, ধাপের নিয়ম, জমা পাতার চাবি।
- **Integration** (`tests/integration`): Cloudflare-এর local runtime-এ সত্যিকারের D1 ও R2-তে service-গুলো। Telegram ও YouTube নকল উত্তর দিয়ে।
- **E2E** (`tests/e2e`): production build, আলাদা ফাঁকা ডেটাবেজ (`.wrangler/e2e`)। ফাইলগুলো নম্বর ধরে একটির পর একটি চলে, আগেরটির ফল পরেরটিতে লাগে।

প্রথমবার browser লাগবে: `npx playwright install chromium`। Chrome বসানো থাকলে `CHROME_PATH` দিয়ে তার ঠিকানা দেওয়া যায়।

সবশেষ ফল আর যা পরীক্ষা করা যায়নি: [পরীক্ষার প্রতিবেদন](07-test-report.md)।

---

<a id="t8"></a>

## ৮. ব্যাকআপ ও পুনরুদ্ধার

| উপায় | কী থাকে | কত দিন |
| --- | --- | --- |
| D1 Time Travel | পুরো ডেটাবেজ, প্রতি মিনিটের অবস্থা | ফ্রি ৭ দিন, Paid ৩০ দিন |
| `wrangler d1 export` | পুরো ডেটাবেজ SQL ফাইলে, পাসওয়ার্ডের hash-সহ | যত দিন রাখেন |
| ড্যাশবোর্ডের **ব্যাকআপ** | ব্যবসার সব তথ্য JSON-এ। অ্যাকাউন্ট ও D1-এ রাখা ছবি বাদে | যত দিন রাখেন |

### ভুল করে কিছু মুছে গেলে: Time Travel

```bash
npx wrangler login
npx wrangler d1 time-travel info birds-of-village-db
npx wrangler d1 time-travel restore birds-of-village-db --timestamp="2027-01-15T14:30:00+06:00"
```

- এটি **পুরো ডেটাবেজ** ওই সময়ে ফেরায়। তারপরের অর্ডারও চলে যায়। তাই আগে ব্যাকআপ নামান, আর সেটিংস থেকে "ওয়েবসাইটে অর্ডার চালু" বন্ধ করুন।
- চালানোর পর একটি bookmark দেখায়। ভুল সময়ে ফিরে গেলে সেটি দিয়ে আবার আগের জায়গায় আসা যায়: `--bookmark=…`।
- শেষে ড্যাশবোর্ড থেকে যেকোনো একটি সেটিংস সেভ করুন, যাতে edge-এ জমা পুরোনো পাতা বাদ পড়ে।
- অল্প কিছু ভুল হলে (একটি পণ্য, একটি লেখা) Time Travel নয়, হাতে আবার লিখুন।

### অন্য অ্যাকাউন্টে বা নতুন ডেটাবেজে নেওয়া

SQL export থেকে, সবচেয়ে সম্পূর্ণ:

```bash
npx wrangler d1 export birds-of-village-db --remote --output=backup.sql
npx wrangler d1 create birds-of-village-db-2
npx wrangler d1 execute birds-of-village-db-2 --remote --file=backup.sql
```

ড্যাশবোর্ডের JSON থেকে, যখন আর কিছু নেই:

```bash
npx wrangler d1 create birds-of-village-db-2          # নাম ও ID wrangler.jsonc-এ বসান
npx wrangler d1 migrations apply birds-of-village-db-2 --remote
node scripts/restore-backup.ts birds-of-village-backup-2027-01-31.json restore.sql
npx wrangler d1 execute birds-of-village-db-2 --remote --file=restore.sql
```

- ডেটাবেজে আগে থেকে অর্ডার থাকলে `restore.sql` নিজে থেমে যায়, চালু দোকান মুছতে পারে না।
- ব্যাকআপ নামানোর মাঝখানে আসা অর্ডার ফাইলে আধা থাকলে script সেটি বাদ দেয়।
- অ্যাকাউন্ট ব্যাকআপে নেই, তাই `/admin/setup` থেকে মালিক আবার বানান।
- R2-র ছবি bucket-এই থাকে। D1-এ রাখা ছবি এই পথে ফেরে না, আবার আপলোড করতে হবে।

`backup.sql`, `restore.sql` ও JSON ফাইলে কাস্টমারের তথ্য থাকে। `.gitignore` এগুলো আটকায়, তবু সাবধান।

ছয় মাসে একবার নতুন একটি পরীক্ষার ডেটাবেজে ফিরিয়ে দেখুন। যে ব্যাকআপ কখনো ফেরানো হয়নি, সেটি আছে ধরে নেওয়া যায় না।

---

<a id="t9"></a>

## ৯. দেখাশোনা

**প্রতি ঘণ্টায় নিজে থেকে** (`app/server/services/maintenance.server.ts`): মেয়াদ শেষ সেশন, অর্ডার দেখার অনুমতি ও rate limit মোছা; ৯০ দিনের পুরোনো নোটিফিকেশন ও ২ বছরের পুরোনো audit log মোছা; চালু থাকলে নতুন ভিডিও আনা (৬ ঘণ্টা পরপর), রাত ৯টায় দিনের হিসাব, আটকে থাকা নোটিফিকেশন আবার পাঠানো। একটি ধাপ ব্যর্থ হলে বাকিগুলো চলে।

**মাসে একবার**

1. Worker-এর **Metrics**: errors, CPU time, request-এর সংখ্যা।
2. D1-এর মাপ (ড্যাশবোর্ডের ব্যাকআপ পাতাতেও দেখায়)।
3. `npm outdated` ও `npm audit`। হালনাগাদের নিয়ম [ভবিষ্যৎ উন্নয়ন ম্যানুয়ালে](05-future-development-manual.md#f10)।

**Log**: Worker-এর **Observability**। কোডে গোপন মান, পাসওয়ার্ড বা কাস্টমারের তথ্য log করা হয় না, নতুন কোডেও করবেন না।

**জমা পাতা** (`edge-cache.server.ts`): দোকানের পাতা দুই জায়গায় জমা থাকে, চালু Worker-এর মেমরিতে (সর্বোচ্চ ৬০টি) আর Cloudflare-এর edge cache-এ। Edge cache-এর নিশ্চয়তা Cloudflare শুধু নিজের ডোমেইনে দেয়, `workers.dev` ঠিকানায় মেমরির কপিটিই ভরসা। জমা পাতা চলে তিনটি জিনিস মিললে: build, `content_version`, আর চলতি ঘণ্টা। ড্যাশবোর্ডের প্রতিটি সফল বদল ও প্রতিটি অর্ডার `content_version` বাড়ায়, তাই বদল সঙ্গে সঙ্গে দেখা যায়। হাতে SQL চালিয়ে কিছু বদলালে এটিও বাড়ান:

```sql
UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'content_version';
```

---

<a id="t10"></a>

## ১০. নিজের কম্পিউটারে চালানো

লাগবে Node.js 22.22 বা তার পরের 22.x। Cloudflare অ্যাকাউন্ট লাগে না।

```bash
npm ci
cp .env.example .dev.vars      # Windows: copy .env.example .dev.vars
npm run dev                    # http://localhost:5173
```

- `/admin/setup` খুলে `.dev.vars`-এর token দিয়ে মালিক বানান।
- `npm run demo` নমুনা পণ্য ও অর্ডার বসায়, `npm run demo:reset` সব মুছে ফাঁকা করে। দুটোই শুধু এই কম্পিউটারের ডেটাবেজে।
- `npm run preview` আসল build চালায়, ঠিকানা `http://localhost:4173`।

Local ডেটাবেজ ও ছবি থাকে `.wrangler/state`-এ। Vite বন্ধ না করে `demo:reset` চালাবেন না।

---

<a id="t11"></a>

## ১১. গতি ও SEO

- প্রথম HTML server থেকেই পুরো আসে। Browser-এ যায় প্রায় ১৪০ KB JavaScript (gzip), CSS ১১ KB।
- ফন্ট ও আইকন নিজেদের। বাইরে থেকে আসে শুধু ইউটিউব ভিডিওর ছবি, আর player আসে চাপ দিলে তবেই।
- ছবি আপলোডের আগেই ব্রাউজারে ৪০০, ৮০০ ও ১৬০০ পিক্সেলে তৈরি হয়, `srcset` দিয়ে ফোন নিজের মাপেরটি নেয়।
- প্রতিটি পাতায় title, description, canonical, `hreflang`, Open Graph। পণ্যে `Product`, লেখায় `Article`, প্রশ্নে `FAQPage`, সঙ্গে `BreadcrumbList`। শুধু পাতায় দেখা যায় এমন তথ্যই এতে থাকে, আর মতামতের তারকা শুধু সত্যিকারের মতামত থাকলে।
- Preview কপিতে `robots.txt` সব আটকায়।

---

<a id="t12"></a>

## ১২. জেনে রাখার মতো সিদ্ধান্ত

| সিদ্ধান্ত | কেন |
| --- | --- |
| একটি Worker, আলাদা frontend ও API নয় | কম জিনিস দেখাশোনা, এক deploy, এক ঠিকানা |
| ORM নেই | D1-এর সীমা ও খরচ চোখের সামনে থাকে, কম কোড |
| Migration Worker-এর ভেতরে | মালিককে terminal খুলতে হয় না |
| `placement: smart` (`wrangler.jsonc`) | এক পাতায় কয়েকবার D1-এ যেতে হয়, তাই Worker ডেটাবেজের কাছে চললে দ্রুত। দর্শক কম থাকলে Cloudflare এটি কাজে না-ও লাগাতে পারে |
| R2 ঐচ্ছিক | কার্ড ছাড়াও ওয়েবসাইট চালু করা যায় |
| `@cloudflare/vite-plugin` 1.x | 2.x শুধু `cloudflare.config.ts` পড়ে, Wrangler দিয়ে deploy হয় না |
| `package.json`-এ `overrides.ws` | উন্নয়নের একটি টুলের পুরোনো `ws`-এর নিরাপত্তা সমস্যা এড়াতে |
| খোঁজায় `LIKE` নয়, `INSTR` | D1 ৫০ byte-এর বড় `LIKE` pattern নেয় না, বাংলায় তা মাত্র ১৬ অক্ষর |
| ব্যাকআপ ৫০০ সারি করে পড়ে browser-এ জোড়া লাগে (`backup/part`) | দোকান যত বড়ই হোক, কোনো request ফ্রি প্ল্যানের CPU সীমায় পড়ে না |
| বাংলার জন্য সাধারণ লেখার ঘর, Word-এর মতো editor নয় | ফোনের সব বাংলা keyboard-এ ঠিকমতো চলে |
| JavaScript ছাড়াও অর্ডার করা যায় | দুর্বল সংযোগে script না এলেও বিক্রি বন্ধ হয় না |
