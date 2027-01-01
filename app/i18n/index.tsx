import { createContext, useContext, type ReactNode } from "react";
import { formatDate, formatDateTime } from "~/core/dates";
import { formatNumber, formatTaka, toBengaliDigits } from "~/core/digits";
import { type Lang, localPath, pick } from "~/core/lang";
import { bn, type Dict } from "./bn";
import { en } from "./en";

export const dictionary = (lang: Lang): Dict => (lang === "en" ? en : bn);

export interface Locale {
  lang: Lang;
  t: Dict;
  /** Chooses between a Bengali and an English value from the database. */
  pick: (bnText: string | null | undefined, enText: string | null | undefined) => string;
  /** Turns "/shop" into the right address for the current language. */
  to: (path: string) => string;
  taka: (value: number) => string;
  num: (value: number) => string;
  /** One decimal place, for average ratings. */
  rating: (value: number) => string;
  date: (ms: number) => string;
  dateTime: (ms: number) => string;
}

export const makeLocale = (lang: Lang): Locale => ({
  lang, t: dictionary(lang),
  pick: (bnText, enText) => pick(lang, bnText, enText),
  to: (path) => localPath(lang, path),
  taka: (value) => formatTaka(value, lang),
  num: (value) => formatNumber(value, lang),
  rating: (value) => (lang === "bn" ? toBengaliDigits(value.toFixed(1)) : value.toFixed(1)),
  date: (ms) => formatDate(ms, lang),
  dateTime: (ms) => formatDateTime(ms, lang),
});

const LOCALES: Record<Lang, Locale> = { bn: makeLocale("bn"), en: makeLocale("en") };
const LocaleContext = createContext<Locale>(LOCALES.bn);

export const LocaleProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <LocaleContext.Provider value={LOCALES[lang]}>{children}</LocaleContext.Provider>;
export const useLocale = (): Locale => useContext(LocaleContext);
export const localeFor = (lang: Lang): Locale => LOCALES[lang];
