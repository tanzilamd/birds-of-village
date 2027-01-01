# GitHub ম্যানুয়াল

GitHub হলো কোড রাখার জায়গা। এখানে রাখলে তিনটি সুবিধা:

- প্রতিটি বদলের ইতিহাস থাকে, ভুল হলে আগের অবস্থায় ফেরা যায়।
- Cloudflare এখান থেকেই নিজে নিজে ওয়েবসাইট হালনাগাদ করে।
- পরে অন্য কেউ বা কোনো AI agent কাজ করলে সবাই একই কোডে কাজ করে।

কোড জানতে হবে না, তবে একটি কম্পিউটার লাগবে (Windows বা Mac)। পুরো কাজে ২০ থেকে ৩০ মিনিট ধরে রাখুন।

<img src="images/go-live.svg" width="760" alt="ZIP থেকে চালু দোকান পর্যন্ত ধাপ">

> [!NOTE]
> বোতামের নামগুলো GitHub-এর নিজের সাহায্য পাতা থেকে মেলানো (নভেম্বর-ডিসেম্বর ২০২৬)। GitHub মাঝে মাঝে নাম বদলায়, তখন কাছাকাছি নামেরটি খুঁজুন।

## সূচি

- [১. GitHub অ্যাকাউন্ট](#g1)
- [২. ZIP খোলা](#g2)
- [৩. GitHub Desktop বসানো](#g3)
- [৪. Private repository বানিয়ে ফাইল তোলা](#g4)
- [৫. কোন ফোল্ডারে কী আছে](#g5)
- [৬. কোড বদলানো](#g6)
- [৭. Commit ও পুরোনো সংস্করণ](#g7)
- [৮. Cloudflare-এর সঙ্গে যোগ](#g8)
- [৯. নিরাপত্তা](#g9)
- [১০. সমস্যা হলে](#g10)

---

<a id="g1"></a>

## ১. GitHub অ্যাকাউন্ট

আগে থেকে থাকলে ২ নম্বরে যান।

1. [github.com](https://github.com) খুলে **Sign up** চাপুন।
2. ইমেইল, পাসওয়ার্ড ও username দিন। ইমেইলে আসা কোড বসান।
3. ফ্রি প্ল্যানই যথেষ্ট। Private repository-ও ফ্রি।
4. **দুই ধাপের যাচাই চালু করুন**: ডান উপরে নিজের ছবি, **Settings**, **Password and authentication**, **Two-factor authentication**। এই অ্যাকাউন্ট হাতছাড়া হলে কেউ আপনার ওয়েবসাইট বদলে দিতে পারবে, তাই এটি বাদ দেবেন না।
5. Recovery code-গুলো নামিয়ে নিরাপদ জায়গায় রাখুন।

---

<a id="g2"></a>

## ২. ZIP খোলা

1. `birds-of-village.zip` ফাইলটি Documents ফোল্ডারে রাখুন।
2. Windows-এ ফাইলে ডান ক্লিক করে **Extract All...**, তারপর **Extract**। Mac-এ দুইবার ক্লিক।
3. ভেতরে `birds-of-village` নামে একটি ফোল্ডার পাবেন। তার ভেতরে `package.json`, `wrangler.jsonc`, `app`, `docs` থাকবে।

> [!TIP]
> Windows কখনো ফোল্ডারের ভেতর একই নামের আরেকটি ফোল্ডার বানায়। যে ফোল্ডারে সরাসরি `package.json` দেখা যায়, সেটিই আসল।

মূল ZIP ফাইলটি মুছবেন না, প্রথম কপি হিসেবে রেখে দিন।

---

<a id="g3"></a>

## ৩. GitHub Desktop বসানো

ব্রাউজার দিয়েও ফাইল তোলা যায়, কিন্তু একবারে ১০০টির বেশি নয়, আর বিন্দু দিয়ে শুরু ফাইল (যেমন `.gitignore`) বাদ পড়তে পারে। এই প্রকল্পে ফাইল অনেক বেশি। তাই GitHub Desktop ব্যবহার করুন।

1. [desktop.github.com](https://desktop.github.com) থেকে নামিয়ে বসান।
2. খুলে সাইন ইন করুন। Windows: **File**, **Options**, **Accounts**, **Sign Into GitHub.com**। Mac: **GitHub Desktop**, **Settings**, **Accounts**।
3. ব্রাউজার খুলবে, অনুমতি দিন।

---

<a id="g4"></a>

## ৪. Private repository বানিয়ে ফাইল তোলা

1. GitHub Desktop-এ **File**, তারপর **Add local repository**।
2. **Choose...** চেপে ২ নম্বর ধাপের `birds-of-village` ফোল্ডারটি দেখান।
3. বলবে ফোল্ডারটি এখনো Git repository নয়। সেখানে **create a repository** লেখা লিংকে চাপুন।
4. যে ঘরগুলো আসবে:
   - **Name**: `birds-of-village`
   - **Initialize this repository with a README**: টিক দেবেন না
   - **Git ignore**: None
   - **License**: None
5. **Create repository** চাপুন।
6. উপরে **Publish repository** চাপুন। **Keep this code private** টিকটি **থাকতেই হবে**। তারপর **Publish repository**।

এবার [github.com](https://github.com)-এ নিজের Repositories তালিকায় `birds-of-village` দেখা যাবে, পাশে **Private** লেখা।

**মিলিয়ে নিন**

- [ ] `package-lock.json` আছে (এটি ছাড়া Cloudflare build করতে পারে না)
- [ ] `migrations` ফোল্ডারে `0001_schema.sql` ও `0002_starter_content.sql` আছে
- [ ] `node_modules`, `build` বা `.dev.vars` নামে কিছু **নেই**

---

<a id="g5"></a>

## ৫. কোন ফোল্ডারে কী আছে

| জায়গা | কী আছে | আপনি বদলাবেন? |
| --- | --- | --- |
| `wrangler.jsonc` | Cloudflare-এর সেটিংস | একবার, ডেটাবেজের ID বসাতে |
| `docs/` | এই ম্যানুয়ালগুলো | না |
| `templates/` | পণ্যের ফাঁকা ও নমুনা CSV | কপি করে নিজের কাজে |
| `app/` | ওয়েবসাইটের কোড | ডেভেলপার বা AI agent |
| `migrations/` | ডেটাবেজের গঠন ও শুরুর লেখা | কখনো না, শুধু নতুন ফাইল যোগ হয় |
| `tests/` | স্বয়ংক্রিয় পরীক্ষা | ডেভেলপার |
| `AGENTS.md`, `CLAUDE.md` | AI agent-এর জন্য নিয়ম | না |

পণ্য, দাম, ছবি, অর্ডার বা লেখা এখানে থাকে না। ওগুলো Cloudflare-এর ডেটাবেজে, আর বদলাতে হয় `/admin` থেকে।

---

<a id="g6"></a>

## ৬. কোড বদলানো

**ছোট বদল, ব্রাউজারেই** (যেমন ডেটাবেজের ID)

1. github.com-এ repository খুলে ফাইলের নামে চাপুন।
2. ডান উপরে পেনসিল আইকন (**Edit this file**) চাপুন।
3. বদলান, তারপর **Commit changes...**। কী বদলালেন এক লাইনে লিখুন।
4. **Commit directly to the `main` branch** রেখে **Commit changes**।

**বড় বদল, কম্পিউটারে**

1. GitHub Desktop-এ আগে **Fetch origin**, তারপর দেখালে **Pull origin** চাপুন। এতে সবশেষ কোড আসে।
2. ফোল্ডারে বদল করুন, বা AI agent-কে দিয়ে করান।
3. Desktop-এর বাঁ দিকে কোন কোন ফাইল বদলেছে দেখাবে।
4. নিচে **Summary** ঘরে কী বদলেছে লিখে **Commit to main** চাপুন।
5. উপরে **Push origin** চাপুন।

`main`-এ push করলেই Cloudflare নতুন সংস্করণ বানিয়ে চালু করে দেয়। তাই নিশ্চিত না হলে push করবেন না। বড় বদলের আগে `npm run check` চালানো উচিত, কীভাবে তা [টেকনিক্যাল ম্যানুয়ালে](04-technical-manual.md#t7)।

---

<a id="g7"></a>

## ৭. Commit ও পুরোনো সংস্করণ

**Commit** মানে এক দফা বদলের ছবি তুলে রাখা। প্রতিটিতে লেখা থাকে কে, কখন, কী বদলেছেন।

- ভালো Summary: "ফোন নম্বরের ঘর বড় করা হয়েছে"। খারাপ: "update"।
- এক commit-এ এক ধরনের কাজ রাখুন। তাহলে ভুলটি আলাদা করে ফেরানো যায়।

**পুরোনো অবস্থা দেখা**: GitHub Desktop-এ **History** ট্যাব, অথবা github.com-এ **Commits**।

**ভুল বদল ফেরানো**

1. **History**-তে ভুল commit-টিতে ডান ক্লিক করে **Revert changes in commit**।
2. **Push origin**।

তাড়া থাকলে আগে Cloudflare থেকেই আগের সংস্করণে ফিরুন (**Deployments**, তিন ফোঁটা, **Rollback**), তারপর ধীরেসুস্থে কোড ঠিক করুন।

কোড ফেরালে ডেটাবেজের পণ্য বা অর্ডার বদলায় না।

---

<a id="g8"></a>

## ৮. Cloudflare-এর সঙ্গে যোগ

Repository তৈরি হলে GitHub-এর কাজ শেষ। এবার [Cloudflare ম্যানুয়াল](03-cloudflare-manual.md) খুলুন। সেখানে ডেটাবেজ বানিয়ে, এই repository জুড়ে দিয়ে ওয়েবসাইট চালু করবেন।

Cloudflare অনুমতি চাইলে শুধু এই একটি repository বেছে দিন (**Only select repositories**), সব নয়।

---

<a id="g9"></a>

## ৯. নিরাপত্তা

- Repository **Private** রাখুন।
- পাসওয়ার্ড, টোকেন, API key, ব্যাকআপ ফাইল বা কাস্টমারের তালিকা কখনো এখানে তুলবেন না। Private হলেও না।
- গোপন মান থাকে শুধু Cloudflare-এর **Variables and Secrets**-এ, আর নিজের কম্পিউটারের `.dev.vars` ফাইলে। `.gitignore` ফাইলটি `.dev.vars`-কে আটকে রাখে, ওটি মুছবেন না।
- ভুল করে গোপন কিছু তুলে ফেললে শুধু মুছলে হবে না, ইতিহাসে থেকে যায়। সঙ্গে সঙ্গে ওই টোকেন বা পাসওয়ার্ড বদলে ফেলুন।

**ডেভেলপারকে ঢুকতে দেওয়া**: repository-র **Settings**, **Collaborators**, **Add people**। কাজ শেষে সরিয়ে দিন। নিজের পাসওয়ার্ড দেবেন না।

---

<a id="g10"></a>

## ১০. সমস্যা হলে

| কী হচ্ছে | কী করবেন |
| --- | --- |
| "This directory does not appear to be a Git repository" | এটি স্বাভাবিক, **create a repository** চাপুন |
| Publish-এর পর ফাইল নেই, শুধু একটি ফোল্ডার | ভুল ফোল্ডার দেখিয়েছেন। যেটিতে সরাসরি `package.json` আছে সেটি দিন |
| "Push rejected" বা "Newer commits on remote" | আগে **Fetch origin**, **Pull origin**, তারপর **Push origin** |
| "Resolve conflicts" দেখাচ্ছে | একই জায়গা দুই দিক থেকে বদলেছে। না বুঝলে **Abort merge** চেপে ডেভেলপারের সাহায্য নিন |
| GitHub একটি secret পেয়েছে বলে আটকে দিচ্ছে | ঠিকই করেছে। ফাইল থেকে গোপন মানটি সরান, আর সেই মান বদলে ফেলুন |
| Push করেছি, ওয়েবসাইট বদলায়নি | Cloudflare-এ Worker-এর **Deployments** ট্যাবে **View build history** দেখুন |
