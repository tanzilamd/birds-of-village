import { formatNumber, formatTaka } from "~/core/digits";
import type { Dict } from "./bn";

const n = (value: number) => formatNumber(value, "en");
const taka = (value: number) => formatTaka(value, "en");
const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

export const en: Dict = {
  nav: {
    home: "Home", shop: "Shop", guides: "Guides", videos: "Videos", blog: "Blog", track: "Track order", cart: "Cart", menu: "Menu", close: "Close", contact: "Contact", faq: "Questions", skip: "Skip to content",
    otherLang: "বাংলা", otherLangShort: "বাং", trackShort: "Track", otherLangLabel: "বাংলায় দেখুন", notice: "Notice", search: "Search", searchHint: "Food, nest pots, guides…", allCategories: "All categories", info: "Information", follow: "Follow us", loading: "Loading", cartCount: (count) => `${plural(count, "item", "items")} in cart`,
  },
  common: {
    seeAll: "See all", back: "Back", from: "From", retry: "Try again", goShop: "Visit the shop", goGuides: "Bird-care guides", required: "Required", optional: "Optional", newTab: "opens in a new tab", page: (page, total) => `Page ${n(page)} of ${n(total)}`,
    prev: "Previous page", next: "Next page", preview: "This is a draft. Only you can see it.", edit: "Edit", onlyBengali: "This text is only available in Bengali for now.",
  },
  home: { pickBird: "Which bird are you shopping for?", birdHint: "Tap a pot", emptyTitle: "We are stocking the shelves", emptyText: "Products will appear here as soon as they are added. Meanwhile, try the videos and guides.", channel: "Visit our YouTube channel" },
  shop: {
    title: "Shop", all: "All products", results: (count) => plural(count, "product", "products"), resultsFor: (query) => `Results for "${query}"`, filters: "Filters", category: "Category", bird: "Bird", anyBird: "All birds", sort: "Sort",
    sorts: { relevance: "Best match", new: "Newest first", price_low: "Lowest price first", price_high: "Highest price first" }, inStock: "In stock only", onSale: "On offer only", apply: "Show results", clear: "Clear filters",
    emptyTitle: "No products match", emptyText: "Try a different spelling, or clear the filters to see everything.", emptyShopTitle: "No products yet", emptyShopText: "New products will appear here as soon as they are added.",
  },
  product: {
    add: "Add to cart", adding: "Adding…", added: "Added to cart", viewCart: "View cart", chooseSize: "Choose a size", size: "Size", qty: "Quantity", less: "One less", more: "One more", inStock: "In stock", soldOut: "Sold out", onlyLeft: (count) => `Only ${n(count)} left`, isNew: "New",
    save: (amount) => `Save ${taka(amount)}`, oldPrice: "Old price", nowPrice: "Price now", sku: "Product code", standard: "Standard", details: "Details", ingredients: "Ingredients", usage: "How to use", suits: "Suitable for", related: "More to see", videos: "Videos about this product", guides: "Related guides",
    askStock: "Contact us to hear when it is back", image: (index, total) => `Picture ${n(index)} of ${n(total)}`, noPhoto: "Photo coming soon", share: "Share", limit: (count) => `Up to ${n(count)} per order`,
    errors: { gone: "This product is not available right now", soldOut: "This size has just sold out", limit: "You cannot add more than this" },
  },
  reviews: {
    title: "Customer reviews", none: "No reviews yet.", verified: "Verified buyer", stars: (rating) => `${n(rating)} out of 5`, summary: (count) => plural(count, "review", "reviews"), write: "Write a review", rating: "How many stars?", body: "How was it?", send: "Send review",
    thanks: "Thank you. It will appear after we have read it.", failed: "The review could not be sent.", starName: (rating) => plural(rating, "star", "stars"),
  },
  cart: {
    title: "Your cart", empty: "Your cart is empty", emptyText: "Add something you like from the shop.", remove: "Remove", update: "Update", subtotal: "Products", delivery: "Delivery", deliveryLater: "Shown when you choose a district", checkout: "Continue to order", keepShopping: "Keep shopping", each: "each",
    removed: "Removed from cart", freeFrom: (amount) => `Free delivery on orders of ${taka(amount)} or more`,
    issues: { unavailable: "This product is no longer sold", out_of_stock: "Sold out, so it is not in the total", reduced: (count) => `Only ${n(count)} available now, so we lowered the quantity`, price_changed: (from) => `The price changed. It was ${taka(from)}` },
  },
  checkout: {
    title: "Place your order", who: "Who is it for", name: "Name", phone: "Mobile number", phoneHint: "We may call this number to confirm the order", where: "Where should we send it", district: "District", chooseDistrict: "Choose a district", area: "Thana or area", address: "Full address",
    addressHint: "House or holding, road, village or neighbourhood", note: "Anything we should know about the order", pay: "How will you pay", summary: "Order summary", subtotal: "Products", delivery: "Delivery", free: "Free", pickDistrict: "Choose a district", total: "Total", place: "Confirm order",
    placing: "Sending your order…", items: (count) => plural(count, "item", "items"), noAccount: "No account needed.",
    manual: {
      send: (amount) => `Send ${taka(amount)}`, personal: "Use Send Money to this number", merchant: "Use Payment to this number", agent: "Use Cash Out to this number", copy: "Copy number", copied: "Copied", reference: "Transaction ID", referenceHint: "The code in the message you get after paying", sender: "Number you sent it from",
      check: "The payment is confirmed after we check it. Never share your PIN or OTP with anyone.",
    },
    closed: "We are not taking online orders right now", closedText: "Please come back later or contact us.", noZone: "We do not take online orders for this district yet. Please contact us.", minOrder: (amount) => `The minimum order is ${taka(amount)}`,
    errors: {
      check: "Please correct the marked fields", name: "Enter your name", phone: "Enter a valid mobile number, for example 01712345678", district: "Choose a district", address: "Enter your full address, at least 8 characters", payment: "Choose how you will pay", reference: "Enter the transaction ID, at least 6 characters", too_long: "Please make this shorter",
      changed: "A price, stock level or delivery charge has changed. Please check the new total and confirm again.", empty: "There is nothing in your cart to order.", closed: "We are not taking online orders right now.", min_order: "This is below the minimum order.", no_delivery: "We do not deliver to this district yet.",
      bad_payment: "This payment method is not available now. Please choose another.", reference_needed: "Enter the transaction ID.", reference_used: "This transaction ID has already been used. Please check it again.", failed: "The order could not be sent. Please try again.", slow_down: "Too many attempts. Please try again in a few minutes.",
    },
  },
  order: {
    thanks: "Thank you, we have your order!", thanksText: "Please keep your order number. We will check the order and confirm it.", number: "Order number", placed: "Ordered on", status: "Status", steps: "Order progress", items: "Products", deliverTo: "Going to", payment: "Payment", paid: "Paid", due: "Still to pay", dueCod: "Pay on delivery", discount: "Discount",
    courier: "Courier", tracking: "Tracking number", help: "Want to talk about this order?", saveNumber: "Copy number", copied: "Copied", payNow: "Send payment details", paySend: "Send for checking", payWaiting: "We have your transaction ID and are checking it.", shopNote: "Note from the shop:", payRejected: "The last transaction ID did not match. Please enter the right one.",
    payErrors: { handled: "Your last details are still being checked.", used: "This transaction ID has already been used.", closed: "This order is not accepting payment details now.", too_many: "Too many attempts. Please contact us.", missing: "The order was not found.", reference: "Enter the transaction ID, at least 6 characters" },
    step: { new: "Order received", pending: "Waiting to be confirmed", confirmed: "Confirmed", processing: "Being packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" },
    message: { new: "We have received your order.", pending: "Waiting to be confirmed. We will contact you.", confirmed: "Your order is confirmed.", processing: "Your parcel is being packed.", shipped: "Your parcel is on its way.", delivered: "Your parcel has arrived.", cancelled: "This order was cancelled.", returned: "The parcel came back to us." },
  },
  track: { title: "Track your order", text: "Enter your order number and the mobile number you used.", number: "Order number", numberHint: "For example BV-1234-5678", phone: "Mobile number", submit: "Show my order", finding: "Looking…", errors: { not_found: "No order matches these two numbers. Please check them again.", slow_down: "Too many attempts. Please try again in 15 minutes." } },
  guides: {
    title: "Bird-care guides", text: "From cage to food, from egg to chick: useful reading for everyday care.", all: "All topics", empty: "Nothing on this topic yet", emptyText: "New guides are being written. Meanwhile, try the videos.", minutes: (count) => `${n(count)} min read`, contents: "In this guide", products: "Useful with this guide", videos: "Related videos",
    more: "Read next", updated: "Updated", sources: "Sources", searchHint: "Search guides", review: { needs_review: "This text has not been reviewed yet.", owner_reviewed: "Checked against our own experience in the aviary.", vet_reviewed: "Reviewed by a veterinarian." },
    disclaimer: "This is general care information, not treatment. If a bird seems ill, take it to a veterinarian.", blogTitle: "Blog", blogText: "News from the aviary and the shop.",
  },
  videos: { title: "Videos", text: "From our YouTube channel, arranged by topic.", play: (title) => `Play video: ${title}`, all: "All videos", products: "Products related to this video", guides: "Guides on this", more: "More videos", onYouTube: "Watch on YouTube", empty: "No videos on this topic yet", subscribe: "Subscribe to the channel" },
  search: { title: "Search", for: (query) => `Results for "${query}"`, products: "Products", guides: "Guides", videos: "Videos", none: "Nothing found", noneText: "Try a shorter word, such as \"seed\" or \"pot\".", start: "Type what you are looking for" },
  contact: { title: "Contact", text: "Write or call with any question about a product, an order or your birds.", phone: "Phone", whatsapp: "WhatsApp", email: "Email", address: "Address", hours: "Contact hours", messenger: "Messenger", facebook: "Facebook", youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", none: "A phone number will be added soon. For now, write to us on Facebook or Messenger." },
  faq: { title: "Common questions", more: "Did not find your answer?", ask: "Write to us" },
  errors: { notFound: "This page does not exist", notFoundText: "The address may be wrong, or the page may have moved.", server: "Something went wrong", serverText: "The problem is on our side. Please try again in a moment.", offline: "You seem to be offline. Check your connection and try again." },
};
