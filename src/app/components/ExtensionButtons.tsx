"use client";

import Link from "next/link";
import { Link2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { CHROME_STORE_URL } from "@/lib/extension";
import ChromeLogo from "./ChromeLogo";

const COPY = {
  it: { add: "Aggiungi a Chrome", link: "Collega l'account", soon: "Prossimamente sul Chrome Web Store" },
  en: { add: "Add to Chrome", link: "Link your account", soon: "Coming soon to the Chrome Web Store" },
};

const BUTTON = "key inline-flex h-12 items-center justify-center gap-2.5 rounded-lg px-5 text-base font-medium";

/** Pulsanti dell'estensione (home e guida): spenti finché CHROME_STORE_URL è null. */
export default function ExtensionButtons() {
  const { language } = useLanguage();
  const t = COPY[language === "en" ? "en" : "it"];
  const add = <><ChromeLogo className="h-4 w-4" /> {t.add}</>;
  const link = <><Link2 size={18} strokeWidth={1.5} /> {t.link}</>;

  if (CHROME_STORE_URL) {
    return (
      <div className="flex flex-wrap gap-3">
        <a href={CHROME_STORE_URL} target="_blank" rel="noopener noreferrer" className={`${BUTTON} key-brand`}>{add}</a>
        <Link href="/extension-link" className={BUTTON}>{link}</Link>
      </div>
    );
  }
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled className={`${BUTTON} key-off`}>{add}</button>
        <button type="button" disabled className={`${BUTTON} key-off`}>{link}</button>
      </div>
      <p className="mt-3 text-sm text-muted">{t.soon}</p>
    </div>
  );
}
