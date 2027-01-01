/** Columns of the product CSV. The import, the export and both templates use this one list. */
export const IMPORT_COLUMNS = [
  "product_code", "name_bn", "name_en", "category", "size_bn", "size_en", "sku", "price", "sale_price", "stock", "low_stock", "species", "summary_bn", "description_bn", "ingredients_bn", "usage_bn", "checked",
] as const;

/** Invented rows that show how the file works. The names say so, in case someone uploads them by mistake. */
export const SAMPLE_ROWS: string[][] = [
  ["demo-seed", "নমুনা দানা (মুছে ফেলুন)", "SAMPLE seed (delete me)", "budgerigar-food", "৫০০ গ্রাম", "500 g", "", "100", "", "10", "3", "budgerigar", "এটি একটি নমুনা সারি", "", "", "", "no"],
  ["demo-seed", "নমুনা দানা (মুছে ফেলুন)", "SAMPLE seed (delete me)", "budgerigar-food", "১ কেজি", "1 kg", "", "190", "180", "5", "3", "budgerigar", "এটি একটি নমুনা সারি", "", "", "", "no"],
  ["demo-pot", "নমুনা হাঁড়ি (মুছে ফেলুন)", "SAMPLE pot (delete me)", "breeding-products", "", "", "", "80", "", "12", "2", "budgerigar;cockatiel", "একটিই সাইজ হলে size ফাঁকা থাকবে", "", "", "", "no"],
];
