import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { NestPot } from "~/components/art/birds";
import { Notice } from "~/components/ui";
import { formatPhone, internationalPhone } from "~/core/phone";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import type { Route } from "./+types/contact";

export const meta = ({ matches }: Route.MetaArgs) => {
  const layout = layoutData(matches);
  return pageSeo({ layout, path: "/contact", title: layout?.lang === "en" ? "Contact" : "যোগাযোগ" });
};

export default function Contact({ matches }: Route.ComponentProps) {
  const { t, pick, lang } = useLocale();
  const settings = layoutData(matches)?.site.settings;
  if (!settings) return null;
  const { contact, social } = settings;
  const address = pick(contact.addressBn, contact.addressEn);
  const hours = pick(contact.hoursBn, contact.hoursEn);
  const link = "font-semibold text-leaf-700 underline underline-offset-4 hover:text-leaf-900";
  const outside = { target: "_blank", rel: "noopener noreferrer", className: link };
  const rows: Array<[typeof Phone, string, ReactNode]> = [];
  if (contact.phone) rows.push([Phone, t.contact.phone, <a href={`tel:${contact.phone}`} className={`${link} text-xl`}>{formatPhone(contact.phone, lang)}</a>]);
  if (contact.whatsapp) rows.push([MessageCircle, t.contact.whatsapp, <a href={`https://wa.me/${internationalPhone(contact.whatsapp)}`} {...outside}>{formatPhone(contact.whatsapp, lang)}</a>]);
  if (social.messenger) rows.push([MessageCircle, t.contact.messenger, <a href={social.messenger} {...outside}>{t.faq.ask}</a>]);
  if (contact.email) rows.push([Mail, t.contact.email, <a href={`mailto:${contact.email}`} className={link}>{contact.email}</a>]);
  if (address) rows.push([MapPin, t.contact.address, <span className="whitespace-pre-line">{address}</span>]);
  if (hours) rows.push([Clock, t.contact.hours, <span className="whitespace-pre-line">{hours}</span>]);
  const pages = [["YouTube", social.youtube], ["Facebook", social.facebook], ["Instagram", social.instagram], ["TikTok", social.tiktok]].filter(([, url]) => url) as Array<[string, string]>;
  return (
    <div className="wrap grid max-w-5xl items-start gap-12 pt-8 lg:grid-cols-[1.4fr_1fr] lg:pt-14">
      <div>
        <h1 className="display text-3xl sm:text-4xl">{t.contact.title}</h1>
        <p className="mt-2 text-lg text-ink-soft">{t.contact.text}</p>
        {!contact.phone && !contact.whatsapp && <Notice tone="warn" className="mt-6">{t.contact.none}</Notice>}
        <ul className="mt-6 border-t border-line">
          {rows.map(([Icon, label, value]) => <li key={label} className="flex items-start gap-4 border-b border-line py-4"><Icon size={22} className="mt-1 shrink-0 text-leaf-700" aria-hidden /><div><p className="text-[0.95rem] text-ink-soft">{label}</p><p className="text-lg">{value}</p></div></li>)}
        </ul>
        {pages.length > 0 && <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">{pages.map(([name, url]) => <a key={name} href={url} {...outside}>{name}</a>)}</p>}
      </div>
      <NestPot tone="coral" bird="cockatiel" className="mx-auto hidden w-72 lg:block" />
    </div>
  );
}
