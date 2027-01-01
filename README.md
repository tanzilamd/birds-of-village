# Birds of Village

ইউটিউব চ্যানেল [@BirdsOfVillage](https://www.youtube.com/@BirdsOfVillage)-এর জন্য বাংলা-প্রথম অনলাইন দোকান, পাখি পালনের গাইড আর মালিকের ড্যাশবোর্ড। Cloudflare-এ চলার জন্য তৈরি।

> **অবস্থা:** নিজের কম্পিউটারে পুরো বানানো ও পরীক্ষা করা। এখনো ইন্টারনেটে চালু করা হয়নি। চালু করবেন আপনি, GitHub ও Cloudflare ম্যানুয়াল ধরে।

<p>
<img src="docs/images/shop-home.jpg" width="210" alt="হোমপেজ">
<img src="docs/images/shop-list.jpg" width="210" alt="দোকান">
<img src="docs/images/shop-checkout.jpg" width="210" alt="চেকআউট">
<img src="docs/images/dashboard.jpg" width="210" alt="মালিকের ড্যাশবোর্ড">
</p>

ছবির পণ্য, দাম ও অর্ডার নমুনা। আসল দোকান শুরু হয় খালি।

## প্রথমে যা করবেন

1. [মালিকের সিদ্ধান্তের তালিকা](docs/06-owner-decisions.md) দেখে ফোন নম্বর, ডেলিভারি চার্জ আর প্রথম পণ্যগুলো ঠিক করুন।
2. [GitHub ম্যানুয়াল](docs/02-github-manual.md) ধরে এই ফোল্ডারটি একটি private repository-তে রাখুন।
3. [Cloudflare ম্যানুয়াল](docs/03-cloudflare-manual.md) ধরে ডেটাবেজ বানান, ওয়েবসাইট চালু করুন, মালিকের অ্যাকাউন্ট খুলুন।
4. [মালিকের ম্যানুয়াল](docs/01-owner-manual.md) দেখে দোকান সাজান।

এক পাতায় সংক্ষেপ: [START-HERE.pdf](START-HERE.pdf)। ম্যানুয়ালগুলো ফোনে পড়ার বা প্রিন্ট করার জন্য [docs/pdf](docs/pdf) ফোল্ডারে PDF হিসেবেও আছে।

| ম্যানুয়াল | কার জন্য |
| --- | --- |
| [১. মালিকের ম্যানুয়াল](docs/01-owner-manual.md) | দোকান চালানো |
| [২. GitHub ম্যানুয়াল](docs/02-github-manual.md) | কোড রাখা |
| [৩. Cloudflare ম্যানুয়াল](docs/03-cloudflare-manual.md) | ইন্টারনেটে চালু করা |
| [৪. টেকনিক্যাল ম্যানুয়াল](docs/04-technical-manual.md) | ডেভেলপার |
| [৫. ভবিষ্যৎ উন্নয়ন](docs/05-future-development-manual.md) | ডেভেলপার ও AI agent |
| [৬. মালিকের সিদ্ধান্তের তালিকা](docs/06-owner-decisions.md) | মালিক, শুরু করার আগে |
| [৭. পরীক্ষার প্রতিবেদন](docs/07-test-report.md) | কী পরীক্ষা হয়েছে, কী হয়নি |

## যা যা আছে

**কাস্টমারের জন্য**: হোমপেজ, পাখি ও ক্যাটাগরি ধরে খোঁজা, একাধিক সাইজের পণ্য, কার্ট, অ্যাকাউন্ট ছাড়া চেকআউট, ক্যাশ অন ডেলিভারি, হাতে মেলানো bKash ও Nagad, নিরাপদ অর্ডার ট্র্যাক, গাইড, ব্লগ, ভিডিও, সাধারণ প্রশ্ন, বাংলা ও ইংরেজি।

**মালিকের জন্য**: আজকের কাজের তালিকা, বিক্রির হিসাব, পণ্য ও ছবি, CSV দিয়ে অনেক পণ্য, স্টক ও তার ইতিহাস, অর্ডারের ধাপ, চালান প্রিন্ট, পেমেন্ট মেলানো, কাস্টমার, তৈরি মেসেজ, গাইড ও ভিডিও, হোমপেজ সাজানো, ডেলিভারি চার্জ, টিমের আলাদা দায়িত্ব, কাজের রেকর্ড, ব্যাকআপ, ঐচ্ছিক Telegram।

## নিজের কম্পিউটারে দেখা

Node.js 22.22 বা তার পরের 22.x লাগবে ([nodejs.org](https://nodejs.org))। Cloudflare অ্যাকাউন্ট লাগে না।

```bash
npm ci
cp .env.example .dev.vars      # Windows: copy .env.example .dev.vars
npm run demo                   # চাইলে: নমুনা পণ্য ও অর্ডার
npm run dev                    # http://localhost:5173
```

মালিকের অ্যাকাউন্ট বানাতে http://localhost:5173/admin/setup খুলুন, token আছে `.dev.vars` ফাইলে।

## For developers

One Cloudflare Worker with React Router 8 (SSR), React 19, TypeScript, Tailwind 4, D1 and optional R2.
Start with [AGENTS.md](AGENTS.md), then the [technical manual](docs/04-technical-manual.md).

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with a local database |
| `npm run demo`, `npm run demo:reset` | Fill or empty the local database |
| `npm run check` | Type check, unit and integration tests, production build |
| `npm run test:e2e` | Browser tests on the production build |
| `npm run deploy:check` | Deploy rehearsal without uploading |
| `npm run deploy` | Build and deploy with Wrangler |
| `npm run templates` | Write the CSV templates again after changing the columns |
| `npm run manuals:pictures`, `npm run manuals:pdf` | Retake the screenshots, rebuild the PDF manuals |

## লাইসেন্স ও মালিকানা

এই কোড, আঁকা ছবি ও লেখা Birds of Village-এর জন্য তৈরি। ব্যবহৃত open source package-গুলোর নিজস্ব লাইসেন্স আছে। ফন্ট Hind Siliguri ও Alkatra, দুটোই SIL Open Font License-এ।
