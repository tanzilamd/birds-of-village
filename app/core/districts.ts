import type { Lang } from "./lang";

type DistrictRow = readonly [code: string, bn: string, en: string];

/** The 64 districts of Bangladesh, grouped by division. Codes are stored with orders, so do not rename them. */
export const DIVISIONS: ReadonlyArray<{ bn: string; en: string; districts: readonly DistrictRow[] }> = [
  { bn: "ঢাকা বিভাগ", en: "Dhaka Division", districts: [
    ["dhaka", "ঢাকা", "Dhaka"], ["faridpur", "ফরিদপুর", "Faridpur"], ["gazipur", "গাজীপুর", "Gazipur"], ["gopalganj", "গোপালগঞ্জ", "Gopalganj"],
    ["kishoreganj", "কিশোরগঞ্জ", "Kishoreganj"], ["madaripur", "মাদারীপুর", "Madaripur"], ["manikganj", "মানিকগঞ্জ", "Manikganj"],
    ["munshiganj", "মুন্সীগঞ্জ", "Munshiganj"], ["narayanganj", "নারায়ণগঞ্জ", "Narayanganj"], ["narsingdi", "নরসিংদী", "Narsingdi"],
    ["rajbari", "রাজবাড়ী", "Rajbari"], ["shariatpur", "শরীয়তপুর", "Shariatpur"], ["tangail", "টাঙ্গাইল", "Tangail"] ] },
  { bn: "চট্টগ্রাম বিভাগ", en: "Chattogram Division", districts: [
    ["bandarban", "বান্দরবান", "Bandarban"], ["brahmanbaria", "ব্রাহ্মণবাড়িয়া", "Brahmanbaria"], ["chandpur", "চাঁদপুর", "Chandpur"],
    ["chattogram", "চট্টগ্রাম", "Chattogram"], ["coxsbazar", "কক্সবাজার", "Cox's Bazar"], ["cumilla", "কুমিল্লা", "Cumilla"], ["feni", "ফেনী", "Feni"],
    ["khagrachhari", "খাগড়াছড়ি", "Khagrachhari"], ["lakshmipur", "লক্ষ্মীপুর", "Lakshmipur"], ["noakhali", "নোয়াখালী", "Noakhali"], ["rangamati", "রাঙ্গামাটি", "Rangamati"] ] },
  { bn: "রাজশাহী বিভাগ", en: "Rajshahi Division", districts: [
    ["bogura", "বগুড়া", "Bogura"], ["chapainawabganj", "চাঁপাইনবাবগঞ্জ", "Chapainawabganj"], ["joypurhat", "জয়পুরহাট", "Joypurhat"], ["naogaon", "নওগাঁ", "Naogaon"],
    ["natore", "নাটোর", "Natore"], ["pabna", "পাবনা", "Pabna"], ["rajshahi", "রাজশাহী", "Rajshahi"], ["sirajganj", "সিরাজগঞ্জ", "Sirajganj"] ] },
  { bn: "খুলনা বিভাগ", en: "Khulna Division", districts: [
    ["bagerhat", "বাগেরহাট", "Bagerhat"], ["chuadanga", "চুয়াডাঙ্গা", "Chuadanga"], ["jashore", "যশোর", "Jashore"], ["jhenaidah", "ঝিনাইদহ", "Jhenaidah"],
    ["khulna", "খুলনা", "Khulna"], ["kushtia", "কুষ্টিয়া", "Kushtia"], ["magura", "মাগুরা", "Magura"], ["meherpur", "মেহেরপুর", "Meherpur"],
    ["narail", "নড়াইল", "Narail"], ["satkhira", "সাতক্ষীরা", "Satkhira"] ] },
  { bn: "বরিশাল বিভাগ", en: "Barishal Division", districts: [
    ["barguna", "বরগুনা", "Barguna"], ["barishal", "বরিশাল", "Barishal"], ["bhola", "ভোলা", "Bhola"], ["jhalokathi", "ঝালকাঠি", "Jhalokathi"],
    ["patuakhali", "পটুয়াখালী", "Patuakhali"], ["pirojpur", "পিরোজপুর", "Pirojpur"] ] },
  { bn: "সিলেট বিভাগ", en: "Sylhet Division", districts: [
    ["habiganj", "হবিগঞ্জ", "Habiganj"], ["moulvibazar", "মৌলভীবাজার", "Moulvibazar"], ["sunamganj", "সুনামগঞ্জ", "Sunamganj"], ["sylhet", "সিলেট", "Sylhet"] ] },
  { bn: "রংপুর বিভাগ", en: "Rangpur Division", districts: [
    ["dinajpur", "দিনাজপুর", "Dinajpur"], ["gaibandha", "গাইবান্ধা", "Gaibandha"], ["kurigram", "কুড়িগ্রাম", "Kurigram"], ["lalmonirhat", "লালমনিরহাট", "Lalmonirhat"],
    ["nilphamari", "নীলফামারী", "Nilphamari"], ["panchagarh", "পঞ্চগড়", "Panchagarh"], ["rangpur", "রংপুর", "Rangpur"], ["thakurgaon", "ঠাকুরগাঁও", "Thakurgaon"] ] },
  { bn: "ময়মনসিংহ বিভাগ", en: "Mymensingh Division", districts: [
    ["jamalpur", "জামালপুর", "Jamalpur"], ["mymensingh", "ময়মনসিংহ", "Mymensingh"], ["netrokona", "নেত্রকোণা", "Netrokona"], ["sherpur", "শেরপুর", "Sherpur"] ] },
];

const BY_CODE = new Map(DIVISIONS.flatMap((division) => division.districts.map((row) => [row[0], row] as const)));

export const DISTRICT_CODES: readonly string[] = [...BY_CODE.keys()];
export const isDistrict = (code: string): boolean => BY_CODE.has(code);

export function districtName(code: string, lang: Lang = "bn"): string {
  const row = BY_CODE.get(code);
  return row ? (lang === "bn" ? row[1] : row[2]) : code;
}
