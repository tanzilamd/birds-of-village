-- Birds of Village: starter content
--
-- Everything here can be edited or deleted from the admin dashboard. Nothing in this file is a price,
-- a stock figure, an ingredient list, a phone number or a customer review: those must come from the owner.
--
-- Facts about the channel (start date, bird groups, video titles) were read from the public YouTube
-- page youtube.com/@birdsofvillage on 1 January 2027.

INSERT INTO meta (key, value) VALUES ('content_version', '1');

INSERT INTO settings (key, value) VALUES
  ('social', '{"youtube":"https://www.youtube.com/@BirdsOfVillage","facebook":"https://www.facebook.com/Birdsofvillage","messenger":"https://m.me/109755047496518","instagram":"","tiktok":""}'),
  ('youtube', '{"channelId":"UCIH6lscYrsTUoh9RB7qmSoA","autoSync":false,"autoPublish":false}');

-- ---------------------------------------------------------------------------
-- Shop structure. Category names are the proposed list from the project brief.
-- ---------------------------------------------------------------------------

INSERT INTO categories (slug, name_bn, name_en, art, sort_order) VALUES
  ('budgerigar-food', 'বাজরিগারের খাবার', 'Budgerigar food', 'seed', 10),
  ('cockatiel-food', 'ককাটেলের খাবার', 'Cockatiel food', 'seed', 20),
  ('lovebird-food', 'লাভবার্ডের খাবার', 'Lovebird food', 'seed', 30),
  ('finch-dove-food', 'ফিঞ্চ ও ঘুঘুর খাবার', 'Finch and dove food', 'seed', 40),
  ('parrot-food', 'টিয়া ও বড় পাখির খাবার', 'Parrot food', 'seed', 50),
  ('soft-food', 'সফট ফুড', 'Soft food', 'soft', 60),
  ('hand-feeding-formula', 'হ্যান্ড ফিডিং ফর্মুলা', 'Hand feeding formula', 'spoon', 70),
  ('supplements', 'সাপ্লিমেন্ট ও গ্রিট', 'Supplements and grit', 'mineral', 80),
  ('breeding-products', 'ব্রিডিং সামগ্রী', 'Breeding products', 'pot', 90),
  ('nesting-materials', 'বাসা তৈরির উপকরণ', 'Nesting materials', 'nest', 100),
  ('bird-accessories', 'খাঁচা ও আনুষঙ্গিক', 'Cage accessories', 'cage', 110),
  ('combo-packages', 'কম্বো প্যাকেজ', 'Combo packages', 'combo', 120);

INSERT INTO species (slug, name_bn, name_en, art, sort_order) VALUES
  ('budgerigar', 'বাজরিগার', 'Budgerigar', 'budgie', 10),
  ('cockatiel', 'ককাটেল', 'Cockatiel', 'cockatiel', 20),
  ('lovebird', 'লাভবার্ড', 'Lovebird', 'lovebird', 30),
  ('finch-java', 'ফিঞ্চ ও জাভা', 'Finch and Java sparrow', 'finch', 40),
  ('dove-pigeon', 'ঘুঘু ও কবুতর', 'Dove and pigeon', 'dove', 50),
  ('parakeet', 'টিয়া', 'Parakeet', 'parakeet', 60);

INSERT INTO topics (slug, name_bn, name_en, art, sort_order) VALUES
  ('budgerigar-care', 'বাজরিগার পালন', 'Budgerigar care', 'budgie', 10),
  ('cockatiel-care', 'ককাটেল পালন', 'Cockatiel care', 'cockatiel', 20),
  ('lovebird-care', 'লাভবার্ড পালন', 'Lovebird care', 'lovebird', 30),
  ('finch-java-care', 'ফিঞ্চ ও জাভা পালন', 'Finch and Java care', 'finch', 40),
  ('dove-pigeon-care', 'ঘুঘু ও কবুতর পালন', 'Dove and pigeon care', 'dove', 50),
  ('parakeet-care', 'টিয়া পালন', 'Parakeet care', 'parakeet', 60),
  ('food-nutrition', 'খাবার ও পুষ্টি', 'Food and nutrition', '', 70),
  ('breeding-nesting', 'ব্রিডিং ও বাসা', 'Breeding and nesting', '', 80),
  ('chick-care', 'বাচ্চার যত্ন ও হ্যান্ড ফিডিং', 'Chick care and hand feeding', '', 90),
  ('hygiene-wellbeing', 'পরিচ্ছন্নতা ও সুস্থতা', 'Hygiene and wellbeing', '', 100),
  ('cage-colony', 'খাঁচা ও কলোনি', 'Cages and colonies', '', 110),
  ('deliveries', 'ডেলিভারির অভিজ্ঞতা', 'Our deliveries', '', 120);

-- ---------------------------------------------------------------------------
-- Delivery and payment. Fees and account numbers are left empty for the owner.
-- ---------------------------------------------------------------------------

INSERT INTO delivery_zones (name_bn, name_en, fee, is_default, sort_order) VALUES
  ('ঢাকা জেলা', 'Dhaka district', NULL, 0, 10),
  ('ঢাকার বাইরে', 'Outside Dhaka', NULL, 1, 20);
INSERT INTO delivery_zone_districts (district, zone_id) SELECT 'dhaka', id FROM delivery_zones WHERE name_en = 'Dhaka district';

INSERT INTO payment_methods (code, kind, name_bn, name_en, instructions_bn, instructions_en, requires_reference, is_enabled, sort_order) VALUES
  ('cod', 'cod', 'ক্যাশ অন ডেলিভারি', 'Cash on delivery', 'পণ্য হাতে পেয়ে ডেলিভারি ম্যানকে টাকা দিন।', 'Pay the delivery person when your parcel arrives.', 0, 1, 10),
  ('bkash', 'manual', 'bKash', 'bKash', '', '', 1, 0, 20),
  ('nagad', 'manual', 'Nagad', 'Nagad', '', '', 1, 0, 30);

-- ---------------------------------------------------------------------------
-- Homepage
-- ---------------------------------------------------------------------------

INSERT INTO home_sections (type, title_bn, title_en, text_bn, text_en, item_limit, sort_order) VALUES
  ('hero', 'প্রয়োজন যতটুকু, কিনুন ততটুকু', 'Buy only as much as you need', 'আপনার ভালোবাসার পাখির খাবার, ব্রিডিং সামগ্রী, পরিচর্যার গাইড আর নিজেদের খামারের ভিডিও।', 'Food and breeding supplies for the birds you love, with care guides and videos from our own aviary.', 6, 10),
  ('banners', '', '', '', '', 4, 20),
  ('featured', 'বাছাই করা পণ্য', 'Picked for you', '', '', 4, 30),
  ('offers', 'চলমান ছাড়', 'Current offers', '', '', 4, 40),
  ('best_sellers', 'যেগুলো বেশি যাচ্ছে', 'Best sellers', 'গত ৯০ দিনে সম্পন্ন হওয়া ডেলিভারির হিসাবে।', 'Based on parcels delivered in the last 90 days.', 4, 50),
  ('new_arrivals', 'নতুন এসেছে', 'New arrivals', '', '', 4, 60),
  ('categories', 'কী খুঁজছেন?', 'What are you looking for?', '', '', 12, 70),
  ('videos', 'চ্যানেল থেকে', 'From the channel', 'খামারের ভেতরের কাজ, ভুল আর শেখা সবই ভিডিওতে।', 'The work, the mistakes and the lessons from our aviary, on video.', 5, 80),
  ('guides', 'পাখি পালনের গাইড', 'Bird-care guides', '', '', 3, 90),
  ('why_us', 'কেন Birds of Village', 'Why Birds of Village', '- **নিজেরাই পাখি পালি।** বাজরিগার, ককাটেল, লাভবার্ড, ফিঞ্চ, ঘুঘু আর টিয়া নিয়ে আমাদের কাজ, যা চ্যানেলে দেখতে পান।
- **যতটুকু দরকার, ততটুকুই।** ছোট প্যাকও নেওয়া যায়, তাই খাবার পড়ে থেকে নষ্ট হয় না।
- **দেখে কিনুন।** পণ্যের সঙ্গে থাকা ভিডিও আর গাইড দেখে সিদ্ধান্ত নিন।', '- **We keep birds ourselves.** Budgerigars, cockatiels, lovebirds, finches, doves and parakeets, as you can see on the channel.
- **Only what you need.** Small packs are available, so food does not go stale.
- **See before you buy.** Watch the video or read the guide linked to each product.', 3, 100),
  ('reviews', 'ক্রেতারা যা বলছেন', 'What buyers say', '', '', 3, 110),
  ('faq', 'সাধারণ প্রশ্ন', 'Common questions', '', '', 5, 120);

-- ---------------------------------------------------------------------------
-- FAQ. Visible answers describe how this website works. Policy answers stay hidden for the owner.
-- ---------------------------------------------------------------------------

INSERT INTO faqs (question_bn, question_en, answer_bn, answer_en, show_on_home, is_visible, sort_order) VALUES
  ('কীভাবে অর্ডার করব?', 'How do I place an order?', 'পণ্য বেছে "কার্টে যোগ করুন" চাপুন। কার্ট থেকে নাম, ফোন আর ঠিকানা দিয়ে অর্ডার নিশ্চিত করুন। শেষে একটি অর্ডার নম্বর পাবেন, সেটি রেখে দিন।', 'Choose a product and tap "Add to cart". Then enter your name, phone number and address to confirm. You will get an order number at the end. Please keep it.', 1, 1, 10),
  ('অর্ডার করতে অ্যাকাউন্ট খুলতে হবে?', 'Do I need an account?', 'না। শুধু নাম, ফোন নম্বর আর ঠিকানা দিলেই হবে।', 'No. Your name, phone number and address are enough.', 1, 1, 20),
  ('ডেলিভারি চার্জ কত?', 'How much is delivery?', 'চার্জ জেলা অনুযায়ী আলাদা। চেকআউটে জেলা বাছলেই চার্জ আর মোট টাকা দেখা যাবে, অর্ডার নিশ্চিত করার আগেই।', 'It depends on your district. Choose your district at checkout and you will see the charge and the total before you confirm.', 1, 1, 30),
  ('টাকা কীভাবে দেব?', 'How can I pay?', 'যে পদ্ধতিগুলো এখন চালু আছে, চেকআউটে সেগুলোই দেখা যাবে। bKash বা Nagad দিয়ে টাকা পাঠালে Transaction ID দিন। আমরা মিলিয়ে দেখার পর পেমেন্ট নিশ্চিত হবে।', 'Checkout shows every method that is available now. If you send money by bKash or Nagad, enter the transaction ID. The payment is confirmed after we check it.', 1, 1, 40),
  ('আমার অর্ডার এখন কোথায়?', 'Where is my order?', '"অর্ডার ট্র্যাক" পাতায় অর্ডার নম্বর আর অর্ডারে দেওয়া ফোন নম্বর লিখুন। অর্ডারের সব ধাপ দেখতে পাবেন।', 'Open "Track order" and enter your order number with the phone number you used. You will see every step.', 1, 1, 50),
  ('অর্ডার বাতিল করা যাবে?', 'Can I cancel my order?', '[মালিক ঠিক করবেন: কোন ধাপ পর্যন্ত বাতিল করা যাবে এবং কীভাবে জানাতে হবে।]', '', 0, 0, 60),
  ('পণ্য ফেরত বা বদল করা যাবে?', 'Can I return or exchange a product?', '[মালিক ঠিক করবেন: কত দিনের মধ্যে, কোন অবস্থায় এবং খরচ কে দেবে।]', '', 0, 0, 70);

-- ---------------------------------------------------------------------------
-- Pages. Policy pages stay unpublished until the owner has filled in the marked decisions.
-- ---------------------------------------------------------------------------

INSERT INTO pages (slug, title_bn, title_en, body_bn, body_en, is_published, owner_note, sort_order) VALUES
('about', 'আমাদের কথা', 'About us', 'Birds of Village শুরু হয়েছে একটি ইউটিউব চ্যানেল থেকে। ২০২২ সালের জুলাই থেকে আমরা বাংলায় পাখি পালনের ভিডিও বানাচ্ছি: বাজরিগার, ককাটেল, লাভবার্ড, ফিঞ্চ, জাভা, ঘুঘু, কবুতর আর টিয়া নিয়ে।

## আমরা কী দেখাই

খাঁচা আর কলোনি সাজানো, খাবার তৈরি, ডিম থেকে বাচ্চা বড় হওয়া, আর যেসব কাজে আমরা নিজেরা ভুল করেছি। সফলতার পাশাপাশি ব্যর্থতার ভিডিওও চ্যানেলে আছে, কারণ সেখান থেকেই সবচেয়ে বেশি শেখা যায়।

## এই ওয়েবসাইট কেন

পাখির খাবার, হাঁড়ি আর বাসার উপকরণ এক জায়গায় রাখতে। সঙ্গে থাকবে সংশ্লিষ্ট ভিডিও আর গাইড, যাতে দেখে-বুঝে কিনতে পারেন।

> প্রয়োজন যতটুকু, কিনুন ততটুকু। আপনার ভালোবাসার পাখির জন্য।', 'Birds of Village began as a YouTube channel. Since July 2022 we have been making videos in Bengali about keeping budgerigars, cockatiels, lovebirds, finches, Java sparrows, doves, pigeons and parakeets.

## What we show

Setting up cages and colonies, preparing food, chicks growing from egg to fledgling, and the things we got wrong. The failures are on the channel too, because they teach the most.

## Why this website

To keep bird food, nest pots and nesting materials in one place, next to the video or guide they belong to, so you can see before you buy.', 1, 'চ্যানেলের তথ্য থেকে লেখা। নিজের গল্প, নাম বা ঠিকানা যোগ করতে চাইলে করুন।', 10),

('delivery', 'ডেলিভারির নিয়ম', 'Delivery', '## ডেলিভারি চার্জ

চার্জ জেলা অনুযায়ী আলাদা। চেকআউটে জেলা বাছলেই চার্জ দেখা যায়।

## কত দিনে পৌঁছাবে

[মালিক ঠিক করবেন: ঢাকায় কত দিন, ঢাকার বাইরে কত দিন।]

## কোন কুরিয়ার

[মালিক ঠিক করবেন: কোন কুরিয়ারে পাঠানো হয়।]

## পার্সেল নেওয়ার সময়

[মালিক ঠিক করবেন: ডেলিভারি ম্যানের সামনে খুলে দেখা যাবে কি না।]', '', 0, 'সময়, কুরিয়ার ও পার্সেল খোলার নিয়ম লিখে তারপর প্রকাশ করুন।', 20),

('returns', 'ফেরত ও রিফান্ড', 'Returns and refunds', '## কখন ফেরত নেওয়া হয়

[মালিক ঠিক করবেন: ভুল বা নষ্ট পণ্য হলে কত দিনের মধ্যে জানাতে হবে।]

## কোন পণ্য ফেরত হয় না

[মালিক ঠিক করবেন: যেমন খোলা খাবারের প্যাকেট।]

## টাকা ফেরত

[মালিক ঠিক করবেন: কীভাবে এবং কত দিনে টাকা ফেরত দেওয়া হয়।]', '', 0, 'ফেরত নীতি একটি আইনি প্রতিশ্রুতি। নিজে ঠিক করে তারপর প্রকাশ করুন।', 30),

('terms', 'ব্যবহারের শর্ত', 'Terms of use', '## অর্ডার

অর্ডার দেওয়ার পর আমরা ফোনে বা মেসেজে নিশ্চিত করতে পারি। স্টক বা দাম নিয়ে ভুল থাকলে পাঠানোর আগে আপনাকে জানানো হবে।

## দাম ও পেমেন্ট

ওয়েবসাইটে দেখানো দাম বাংলাদেশি টাকায়। bKash বা Nagad পেমেন্ট আমরা মিলিয়ে দেখার পর নিশ্চিত হয়।

## পাখির স্বাস্থ্য

গাইড ও ভিডিও সাধারণ পরিচর্যার তথ্য। এগুলো ভেটেরিনারি চিকিৎসকের পরামর্শের বিকল্প নয়।

## আমাদের ব্যবসার পরিচয়

[মালিক ঠিক করবেন: ব্যবসার নাম, ঠিকানা, ট্রেড লাইসেন্স ও DBID নম্বর থাকলে দিন।]', '', 0, 'ব্যবসার পরিচয় ও লাইসেন্সের তথ্য দিয়ে, প্রয়োজনে আইনজীবীকে দেখিয়ে প্রকাশ করুন।', 40),

('privacy', 'গোপনীয়তা', 'Privacy', '## আমরা কী তথ্য রাখি

অর্ডার করলে আপনার নাম, ফোন নম্বর, ঠিকানা আর অর্ডারের বিবরণ রাখি। bKash বা Nagad পেমেন্ট করলে আপনার দেওয়া নম্বর আর Transaction ID রাখি। আমরা কখনো PIN বা OTP চাই না।

## কেন রাখি

অর্ডার পাঠানো, আপনার সঙ্গে যোগাযোগ আর হিসাব রাখার জন্য। পার্সেল পৌঁছাতে নাম, ফোন ও ঠিকানা কুরিয়ারকে দিতে হয়।

## কুকি

- কার্টে কী রেখেছেন তা মনে রাখতে একটি কুকি, ৩০ দিন।
- এই ব্রাউজার থেকে নিজের অর্ডার দেখতে একটি কুকি, ৯০ দিন।

বিজ্ঞাপন বা নজরদারির কোনো কুকি আমরা ব্যবহার করি না।

## ইউটিউব

ভিডিওর ছবি ইউটিউবের সার্ভার থেকে আসে। ভিডিও চালু হয় শুধু আপনি প্লে চাপলে, তখন ইউটিউবের নিজস্ব নিয়ম প্রযোজ্য।

## তথ্য মুছে ফেলা

আপনার তথ্য মুছে ফেলতে চাইলে আমাদের জানান। চলমান অর্ডার শেষ হলে আমরা নাম, ফোন ও ঠিকানা মুছে দেব।', '## What we keep

When you order we keep your name, phone number, address and order details. If you pay by bKash or Nagad we keep the sender number and transaction ID you enter. We never ask for your PIN or OTP.

## Why

To send your order, contact you about it and keep our accounts. The courier needs your name, phone number and address to deliver the parcel.

## Cookies

- One cookie remembers your cart for 30 days.
- One cookie lets this browser open your own orders for 90 days.

We do not use advertising or tracking cookies.

## YouTube

Video pictures load from YouTube. A video plays only when you press play, and YouTube''s own rules then apply.

## Deleting your details

Contact us if you want your details removed. Once any open order is finished, we will delete your name, phone number and address.', 1, 'ওয়েবসাইট যেভাবে কাজ করে তার সঙ্গে মিলিয়ে লেখা। একবার পড়ে নিন।', 50);

-- ---------------------------------------------------------------------------
-- Message templates for WhatsApp, SMS or Messenger
-- ---------------------------------------------------------------------------

INSERT INTO message_templates (code, name, body, sort_order) VALUES
('confirm', 'অর্ডার নিশ্চিত', 'আসসালামু আলাইকুম {নাম},
আপনার অর্ডার {অর্ডার} নিশ্চিত হয়েছে।
{পণ্য}
মোট: {মোট}
পাঠানোর পর জানিয়ে দেব।
{দোকান}', 10),
('unreachable', 'ফোনে পাওয়া যায়নি', 'আসসালামু আলাইকুম {নাম},
আপনার অর্ডার {অর্ডার} নিশ্চিত করতে ফোন করেছিলাম, পাইনি। সুবিধামতো একটু জানাবেন, তাহলে পাঠিয়ে দেব।
{দোকান}', 20),
('payment', 'পেমেন্ট মনে করিয়ে দেওয়া', 'আসসালামু আলাইকুম {নাম},
অর্ডার {অর্ডার}-এর {বাকি} এখনো বাকি আছে। টাকা পাঠিয়ে থাকলে Transaction ID এখানে দিন:
{লিংক}
{দোকান}', 30),
('shipped', 'পার্সেল পাঠানো হয়েছে', 'আসসালামু আলাইকুম {নাম},
আপনার অর্ডার {অর্ডার} পাঠানো হয়েছে।
কুরিয়ার: {কুরিয়ার}
ট্র্যাকিং: {ট্র্যাকিং}
ডেলিভারির সময় দিতে হবে: {বাকি}
{দোকান}', 40),
('review', 'ডেলিভারির পর ধন্যবাদ', 'আসসালামু আলাইকুম {নাম},
অর্ডার {অর্ডার} হাতে পেয়েছেন আশা করি। কেমন লাগল এখানে লিখতে পারেন:
{লিংক}
ধন্যবাদ, {দোকান}', 50);

-- ---------------------------------------------------------------------------
-- Real videos from the channel. Titles are the channel's own, shortened to their first part.
-- published_at only keeps the order. The website does not print dates for these.
-- ---------------------------------------------------------------------------

WITH v (id, bn, en, topic, featured, days) AS (VALUES
  ('c8RRk6Tx5YE', 'নতুন পাখি কেনার পর প্রথম ৭ দিন কী করবেন? যে ভুলগুলো করবেন না', 'New Bird Care Tips', 'hygiene-wellbeing', 1, 13),
  ('Xe1sLZAj2QI', 'কোন পাখির প্রতিদিন কত গ্রাম খাবার প্রয়োজন', '', 'food-nutrition', 1, 30),
  ('Gipji5yz4Ug', 'লাভবার্ড পালন পদ্ধতি A to Z: শুরু থেকে ব্রিডিং পর্যন্ত সম্পূর্ণ গাইড লাইন', 'Lovebird keeping A to Z', 'lovebird-care', 1, 52),
  ('cuC0bhtIefs', 'ডায়মন্ড ডাভ ঘুঘু পালন পদ্ধতি: A to Z সম্পূর্ণ গাইড', 'Diamond dove keeping A to Z', 'dove-pigeon-care', 1, 42),
  ('MqhKoDhXNfU', 'তীব্র শীতেও বাজরিগার পাখির ব্রিডিং, প্রতিটি হাঁড়িতে ডিম ও বাচ্চা', 'Budgie Colony', 'budgerigar-care', 0, 14),
  ('QINt0FTFGl0', 'ঘুঘু পাখির খাঁচায় সিডি লাগানোর আসল কারণ কী?', 'Diamond dove cage setup', 'cage-colony', 0, 16),
  ('FA1L2htPSxg', 'সব পাখির নতুন আপডেট: বাজরিগার, ককাটেল, লাভবার্ড ও ফিঞ্চ পাখির বর্তমান অবস্থা', '', 'cage-colony', 0, 18),
  ('4pcfdetjLrE', 'ফিঞ্চ পাখির ৪টি খাঁচায় ১০টি ডিম! ১৪টি বাচ্চা পেলাম!', 'Finch bird cage setup', 'finch-java-care', 0, 21),
  ('KkLfqf2A200', 'ককাটেল পাখির আদমশুমারি করতে গিয়ে মহা বিপদ!', 'Cockatiel Bird Colony Update', 'cockatiel-care', 0, 8),
  ('AihV2JkcneU', 'পাখি ডিম দেয় না কেন: ১০টি গুরুত্বপূর্ণ কারণ জানুন', '', 'breeding-nesting', 0, 24),
  ('y1wLAkPhUDc', 'কোন পাখি পালন করলে দ্রুত ডিম ও বাচ্চা পাওয়া যায়?', 'Best Breeding Birds', 'breeding-nesting', 0, 33),
  ('hpq7mheBdqk', '149th Delivery Done: প্রয়োজন যতটুকু কিনুন ততটুকু, আপনার ভালোবাসার পাখির জন্য', 'Birds Foods Village', 'deliveries', 0, 23),
  ('JXQGZtt5ZI4', 'পাখির সফট ফুড তৈরি করবেন ১ বার, খাওয়াবেন ১২ মাস', 'Bird soft food', 'food-nutrition', 0, 150),
  ('aA57-3u-hCw', 'পাখি কী কী শাক খায়: পাখিগুলোর জন্য কলমি শাক চাষ করলাম', 'Budgie eating vegetables', 'food-nutrition', 0, 1100),
  ('khgNW86tcEo', 'পাখির গ্রিট কী', 'What is bird grit?', 'food-nutrition', 0, 1110),
  ('Ua617dp8vCI', 'ককাটেল পাখির খাবার তালিকা', 'Cockatiel bird food list', 'cockatiel-care', 0, 1460),
  ('W_BJqIKm5lA', 'বাজরিগার খাবার তালিকা: ৩০ দিনের খাবার ও ১২ পদের দানাদার', 'Budgies bird food list', 'budgerigar-care', 0, 1465),
  ('r14odEsE6Ys', 'টিয়া পাখির খাবার তালিকা: সপ্তাহে কী খাওয়াবেন', 'Indian ringneck parrot food list', 'parakeet-care', 0, 1470),
  ('c0YC_QZmbf8', 'ডায়মন্ড ঘুঘু পাখির খাবার', 'Diamond dove food chart', 'dove-pigeon-care', 0, 1475),
  ('1f9XpOPiX8c', 'ফিঞ্চ পাখির খাবার তালিকা', 'Finch bird egg food', 'finch-java-care', 0, 1480)
)
INSERT INTO videos (youtube_id, title_bn, title_en, topic_id, is_featured, published_at, created_at)
SELECT v.id, v.bn, v.en, (SELECT t.id FROM topics t WHERE t.slug = v.topic), v.featured, unixepoch() * 1000 - v.days * 86400000, unixepoch() * 1000 FROM v;

-- ---------------------------------------------------------------------------
-- Guides. Every one is an unpublished draft marked "needs review", with its sources listed.
-- General husbandry only: no diagnosis, no medicine names, no doses.
-- ---------------------------------------------------------------------------

INSERT INTO articles (kind, slug, title_bn, title_en, excerpt_bn, body_bn, topic_id, status, review_status, sources, created_at, updated_at)
VALUES ('guide', 'new-bird-first-weeks', 'নতুন পাখি ঘরে আনার পর প্রথম কয়েক সপ্তাহ', 'The first weeks with a new bird', 'আলাদা রাখা, শান্ত জায়গা, চেনা খাবার আর প্রতিদিনের নজর। নতুন ও পুরোনো দুই দলকেই নিরাপদ রাখার সহজ নিয়ম।', 'নতুন পাখি দেখতে সুস্থ হলেও ভেতরে রোগ বহন করতে পারে, যা আপনার পুরোনো পাখিদের মধ্যে ছড়াতে পারে। আবার জায়গা বদলের ধকলে সুস্থ পাখিও প্রথম কয়েক দিন চুপচাপ থাকে। তাই প্রথম কয়েক সপ্তাহে তাড়াহুড়া নয়।

## আলাদা রাখুন অন্তত ৩০ দিন

- নতুন পাখিকে আলাদা ঘরে রাখুন, পুরোনো পাখির খাঁচার পাশে নয়। পশু চিকিৎসকেরা সাধারণত ৩০ থেকে ৪৫ দিন আলাদা রাখতে বলেন।
- আলাদা খাবারের পাত্র, পানির পাত্র আর পরিষ্কারের কাপড় ব্যবহার করুন।
- আগে পুরোনো পাখির কাজ সারুন, তারপর নতুনের। দুই কাজের মাঝে সাবান দিয়ে হাত ধুয়ে নিন।

## প্রথম কয়েক দিন

- খাঁচা রাখুন শান্ত জায়গায়, সরাসরি রোদ ও ঠান্ডা বাতাসের বাইরে।
- আগের মালিক কী খাবার দিতেন জেনে নিন, শুরুতে সেটাই দিন। বদলাতে হলে ধীরে ধীরে বদলান।
- বারবার হাতে ধরা বা খাঁচা সরানো এড়িয়ে চলুন।

## প্রতিদিন যা লিখে রাখবেন

| কী দেখবেন | কেন |
|---|---|
| কতটা খাচ্ছে ও পান করছে | হঠাৎ কমা বা বাড়া অসুস্থতার লক্ষণ হতে পারে |
| মলের রং ও ধরন | বদল হলে সহজে ধরা পড়ে |
| শ্বাস, বসার ভঙ্গি, চঞ্চলতা | পাখি অসুস্থতা লুকায়, ছোট বদলই আগে চোখে পড়ে |

> [!warning]
> কোনো বদল দেখলে নিজে থেকে ওষুধ না দিয়ে ভেটেরিনারি চিকিৎসকের সঙ্গে কথা বলুন। সম্ভব হলে নতুন পাখি আনার পরই একবার দেখিয়ে নিন।

@[video](https://www.youtube.com/watch?v=c8RRk6Tx5YE)',
  (SELECT id FROM topics WHERE slug = 'hygiene-wellbeing'), 'draft', 'needs_review', 'VCA Animal Hospitals, Introducing a New Pet Bird: https://vcahospitals.com/know-your-pet/introducing-a-new-pet-bird
California Department of Food and Agriculture, Pet Bird Care and Disease Prevention Guide: https://www.cdfa.ca.gov/AHFSS/Animal_Health/pdfs/pet_bird_care_and_disease_prevention.pdf
MSD Veterinary Manual, Illness in Pet Birds: https://www.msdvetmanual.com/bird-owners/routine-care-and-safety-of-birds/illness-in-pet-birds', unixepoch() * 1000, unixepoch() * 1000);

INSERT INTO article_videos (article_id, video_id) SELECT a.id, v.id FROM articles a, videos v WHERE a.slug = 'new-bird-first-weeks' AND v.youtube_id = 'c8RRk6Tx5YE';

INSERT INTO articles (kind, slug, title_bn, title_en, excerpt_bn, body_bn, topic_id, status, review_status, sources, created_at, updated_at)
VALUES ('guide', 'cage-cleaning-routine', 'খাঁচা পরিষ্কার রাখার সহজ রুটিন', 'A simple cage-cleaning routine', 'প্রতিদিন পাঁচ মিনিট আর সপ্তাহে একদিন। কোন কাজ কখন করবেন, আর পরিষ্কারের সময় কী এড়াবেন।', 'খাঁচার তলায় মল, খোসা আর ভেজা খাবার জমলে জীবাণু ও ছত্রাক বাড়ে। একদিনে সব না করে ছোট ছোট নিয়মিত কাজ সবচেয়ে ভালো কাজ করে।

## প্রতিদিন

1. খাবার ও পানির পাত্র ধুয়ে ভালো করে শুকিয়ে নিন। ভেজা পাত্রে দানা দিলে দ্রুত ছত্রাক ধরে।
2. খাঁচার তলার কাগজ বদলান।
3. শাকসবজি বা সফট ফুডের যা পড়ে আছে সরিয়ে ফেলুন।
4. দাঁড়ে মল লেগে থাকলে মুছে দিন।

## সপ্তাহে একদিন

1. পাখিকে অন্য ঘরে নিরাপদ খাঁচায় সরান।
2. দাঁড়, খেলনা আর তলার ট্রে খুলে গরম পানি ও হালকা সাবানে ঘষে ধুয়ে নিন।
3. পরিষ্কার পানিতে এমনভাবে ধুয়ে ফেলুন যেন সাবান বা জীবাণুনাশকের কিছু না থাকে।
4. সব পুরোপুরি শুকানোর পর পাখি ফেরান।

> [!danger]
> পাখির ফুসফুস খুব সংবেদনশীল। কড়া জীবাণুনাশক, স্প্রে, আগরবাতি বা রঙের গন্ধের কাছে পাখি রাখবেন না। যে গন্ধ আপনার নাকে লাগে, তা পাখির জন্য ক্ষতিকর হতে পারে।

## পাত্র কোথায় বসাবেন

খাবার ও পানির পাত্র দাঁড়ের ঠিক নিচে রাখবেন না, মল পড়ে নোংরা হয়।',
  (SELECT id FROM topics WHERE slug = 'hygiene-wellbeing'), 'draft', 'needs_review', 'VCA Animal Hospitals, Cage Hygiene: https://vcahospitals.com/know-your-pet/cage-hygiene
Agriculture Victoria, Pet bird care practices: https://agriculture.vic.gov.au/livestock-and-animals/animal-welfare-victoria/other-pets/pet-birds/petcare-practices-research-results
RSPCA Australia, How to help your pet bird have a good life: https://www.rspca.org.au/latest-news/blog/how-help-your-pet-bird-have-good-life/', unixepoch() * 1000, unixepoch() * 1000);

INSERT INTO articles (kind, slug, title_bn, title_en, excerpt_bn, body_bn, topic_id, status, review_status, sources, created_at, updated_at)
VALUES ('guide', 'beyond-seeds-balanced-diet', 'শুধু দানা নয়: পাখির খাবারে ভারসাম্য', 'Beyond seeds: a balanced diet', 'দানার সঙ্গে তাজা শাকসবজি কেন দরকার, কোন খাবার একদম দেওয়া যাবে না, আর দানা কীভাবে রাখলে ভালো থাকে।', 'পাখিরা দানা খুব পছন্দ করে, কিন্তু শুধু দানায় চর্বি বেশি আর ক্যালসিয়াম ও ভিটামিন এ কম থাকে। মিশ্রণ দিলেও অনেক পাখি পছন্দেরটা বেছে খেয়ে বাকিটা ফেলে দেয়। তাই খাবারে বৈচিত্র্য জরুরি।

## থালায় যা যা থাকতে পারে

- **প্রধান খাবার:** প্রজাতি অনুযায়ী মানসম্মত দানা বা পিলেট।
- **তাজা শাকসবজি:** ভালো করে ধুয়ে অল্প করে দিন, না খেলে কয়েক ঘণ্টার মধ্যে সরিয়ে ফেলুন।
- **অল্প ফল:** ফলে চিনি বেশি, তাই পরিমাণে কম।
- **পরিষ্কার পানি:** প্রতিদিন বদলান।

নতুন কিছু একবারে নয়, আগের খাবারের সঙ্গে অল্প করে মিশিয়ে দিন এবং পাখি ঠিকমতো খাচ্ছে কি না দেখুন।

> [!danger]
> অ্যাভোকাডো, চকলেট, চা-কফি, অ্যালকোহল আর নোনতা খাবার পাখিকে দেবেন না। ভুলে খেয়ে ফেললে সঙ্গে সঙ্গে ভেটেরিনারি চিকিৎসকের সঙ্গে যোগাযোগ করুন।

## দানা ভালো রাখার নিয়ম

- শুকনো, ঠান্ডা জায়গায় মুখবন্ধ পাত্রে রাখুন।
- যতটুকু লাগবে ততটুকু কিনুন। পুরোনো দানায় ছত্রাক ধরলে তা লিভারের ক্ষতি করতে পারে।
- ভেজা, গন্ধ হওয়া বা দলা পাকানো দানা ফেলে দিন।

> [!info]
> কোন পাখির কতটুকু লাগবে তা প্রজাতি, বয়স আর স্বাস্থ্যের ওপর নির্ভর করে। ভিটামিন বা ওষুধ দেওয়ার আগে চিকিৎসকের পরামর্শ নিন, কারণ বেশি দিলেও ক্ষতি হয়।',
  (SELECT id FROM topics WHERE slug = 'food-nutrition'), 'draft', 'needs_review', 'MSD/Merck Veterinary Manual, Nutritional Disorders of Pet Birds: https://www.merckvetmanual.com/bird-owners/disorders-and-diseases-of-birds/nutritional-disorders-of-pet-birds
PetMD, Foods That Are Toxic to Birds: https://www.petmd.com/bird/foods-are-toxic-birds
University of Liverpool, Feeding your pet parrot: https://www.liverpool.ac.uk/media/livacuk/veterinaryscience/Parrot,diet.pdf', unixepoch() * 1000, unixepoch() * 1000);

INSERT INTO article_videos (article_id, video_id) SELECT a.id, v.id FROM articles a, videos v WHERE a.slug = 'beyond-seeds-balanced-diet' AND v.youtube_id = 'Xe1sLZAj2QI';

INSERT INTO article_videos (article_id, video_id) SELECT a.id, v.id FROM articles a, videos v WHERE a.slug = 'beyond-seeds-balanced-diet' AND v.youtube_id = 'aA57-3u-hCw';

INSERT INTO articles (kind, slug, title_bn, title_en, excerpt_bn, body_bn, topic_id, status, review_status, sources, created_at, updated_at)
VALUES ('guide', 'signs-of-illness-when-to-see-a-vet', 'পাখি অসুস্থ মনে হলে কী দেখবেন, কখন চিকিৎসকের কাছে যাবেন', 'Signs of illness and when to see a vet', 'পাখি অসুস্থতা লুকিয়ে রাখে। কোন লক্ষণ দেখলে দেরি না করে ভেটেরিনারি চিকিৎসকের কাছে নেবেন তার তালিকা।', 'প্রকৃতিতে দুর্বল পাখি সহজে শিকার হয়, তাই পাখি স্বভাবেই অসুস্থতা লুকায়। লক্ষণ চোখে পড়ার আগে সে হয়তো কয়েক দিন ধরেই অসুস্থ। এ জন্য আপনার পাখির স্বাভাবিক আচরণ চেনা সবচেয়ে কাজের।

## যেসব বদলে সতর্ক হবেন

- দিনের বেশির ভাগ সময় পালক ফুলিয়ে বসে থাকা
- চোখ বন্ধ করে স্বাভাবিকের চেয়ে বেশি ঘুমানো
- খাওয়া বা পান করা হঠাৎ কমা বা বাড়া
- মলের রং, পরিমাণ বা ধরন বদলে যাওয়া
- ডাকাডাকি কমে যাওয়া, খাঁচার তলায় বসে থাকা
- দুর্বলতা বা ভারসাম্য হারানো

> [!danger]
> মুখ হাঁ করে শ্বাস নেওয়া, শ্বাসের সঙ্গে লেজ ওঠানামা, রক্তপাত বা দাঁড়াতে না পারা জরুরি অবস্থা। অপেক্ষা না করে চিকিৎসকের কাছে নিন।

## চিকিৎসকের কাছে নেওয়ার আগে

1. পাখিকে শান্ত, উষ্ণ ও অন্য পাখি থেকে আলাদা জায়গায় রাখুন।
2. কবে থেকে কী বদল দেখছেন লিখে নিন। মলের ছবি তুলে রাখুন।
3. কী খাবার বা সাপ্লিমেন্ট দিয়েছেন তার তালিকা সঙ্গে নিন।

## যা করবেন না

- অন্যের পাখির ওষুধ বা মানুষের ওষুধ দেবেন না।
- ভিডিও বা পোস্ট দেখে ওষুধের মাত্রা ঠিক করবেন না। ভুল মাত্রা ছোট পাখির জন্য প্রাণঘাতী হতে পারে।

> [!info]
> এই লেখা রোগ নির্ণয় বা চিকিৎসার জন্য নয়। কখন সাহায্য নেবেন, শুধু সেটুকু বোঝার জন্য।',
  (SELECT id FROM topics WHERE slug = 'hygiene-wellbeing'), 'draft', 'needs_review', 'MSD Veterinary Manual, Illness in Pet Birds: https://www.merckvetmanual.com/bird-owners/routine-care-and-safety-of-birds/illness-in-pet-birds
VCA Animal Hospitals, Recognizing the Signs of Illness in Pet Birds: https://vcahospitals.com/know-your-pet/pet-health-articles/recognizing-the-signs-of-illness-in-pet-birds', unixepoch() * 1000, unixepoch() * 1000);

INSERT INTO articles (kind, slug, title_bn, title_en, excerpt_bn, body_bn, topic_id, status, review_status, sources, created_at, updated_at)
VALUES ('guide', 'winter-bird-room-safety', 'শীতে পাখির ঘর নিরাপদে গরম রাখা', 'Keeping the bird room safely warm in winter', 'ঠান্ডা বাতাস আটকানো আর নিরাপদে গরম রাখার উপায়, আর হিটার বা আগুন ব্যবহারে যে ঝুঁকিগুলো মনে রাখবেন।', 'শীতে পাখির সবচেয়ে বড় সমস্যা হঠাৎ তাপমাত্রা কমা আর সরাসরি ঠান্ডা বাতাস। বেশি গরম করার চেয়ে বাতাস আটকানো আর তাপমাত্রা একরকম রাখা বেশি জরুরি।

## আগে বাতাস আটকান

- রাতে খাঁচার তিন পাশ মোটা কাপড়ে ঢাকুন, সামনে কিছুটা খোলা রাখুন যেন বাতাস চলে।
- দরজা-জানালার ফাঁক দিয়ে আসা বাতাসের সোজাসুজি খাঁচা রাখবেন না।
- দিনে সকালের রোদ পায় এমন জায়গায় কিছুক্ষণ রাখুন, পাশে ছায়াও যেন থাকে।

## হিটার ব্যবহার করলে

- খাঁচা থেকে দূরে রাখুন, যেন পাখি বা কাপড় ছুঁতে না পারে।
- তার পাখির নাগালের বাইরে রাখুন।
- ঘুমানোর সময় বা কেউ না থাকলে বন্ধ রাখুন।
- থার্মোমিটার রেখে তাপমাত্রা দেখুন, আন্দাজে নয়।

> [!danger]
> বন্ধ ঘরে কয়লা, কাঠ বা কেরোসিন জ্বালাবেন না। ধোঁয়া আর কার্বন মনোক্সাইড পাখি ও মানুষ দুইয়ের জন্যই প্রাণঘাতী। ননস্টিক (PTFE) আস্তরণের কোনো জিনিস গরম হলে যে ধোঁয়া বের হয় তাতেও পাখি দ্রুত মারা যেতে পারে।

## কখন সতর্ক হবেন

পাখি সারাক্ষণ পালক ফুলিয়ে বসে থাকলে, খাওয়া কমালে বা শ্বাসে কষ্ট হলে শুধু ঠান্ডা ভেবে বসে থাকবেন না। ভেটেরিনারি চিকিৎসকের সঙ্গে কথা বলুন।',
  (SELECT id FROM topics WHERE slug = 'cage-colony'), 'draft', 'needs_review', 'RSPCA Australia Knowledgebase, Keeping birds safe against household hazards: https://kb.rspca.org.au/categories/companion-animals/other-pets/birds/how-will-i-keep-my-bird-safe-against-household-hazards
VCA Animal Hospitals, Household Hazards and Dangers to Birds: https://vcahospitals.com/know-your-pet/household-hazards-and-dangers-to-birds', unixepoch() * 1000, unixepoch() * 1000);
