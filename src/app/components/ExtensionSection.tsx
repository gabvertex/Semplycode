"use client";

import React from "react";
import { MousePointerClick, PanelRight, Bookmark, Clock } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { CHROME_STORE_URL } from "@/lib/extension";
import ChromeLogo from "./ChromeLogo";
import DemoVideo from "./DemoVideo";
import Scene3D from "./scene3d/Scene3D";
import extension from "@/assets/3d/extension.webp";

const COPY = {
  it: {
    title: "Analizza il codice dove lo trovi",
    subtitle:
      "Con l'estensione per Chrome selezionerai il codice su GitHub, nella documentazione o su Stack Overflow e lo analizzerai nel pannello laterale, senza copiarlo altrove.",
    perks: [
      { icon: MousePointerClick, title: "Seleziona e analizza", desc: "Selezioni il codice e premi il pulsante che compare: il pannello si apre con il codice già dentro." },
      { icon: PanelRight, title: "Nel pannello laterale", desc: "Stesse modalità della webapp, accanto alla pagina che stai leggendo." },
      { icon: Bookmark, title: "Stesso cassetto", desc: "Le note salvate dall'estensione compaiono anche nella webapp." },
    ],
    video: "Il codice di una pagina di appunti, analizzato senza uscire dalla pagina.",
    status: "Prossimamente",
    add: "Aggiungi a Chrome",
    soon: "Non è ancora sul Chrome Web Store",
  },
  en: {
    title: "Analyze code where you find it",
    subtitle:
      "With the Chrome extension you'll select code on GitHub, in docs or on Stack Overflow and analyze it in the side panel, without copying it anywhere.",
    perks: [
      { icon: MousePointerClick, title: "Select and analyze", desc: "Select the code and press the button that appears: the panel opens with the code already in it." },
      { icon: PanelRight, title: "In the side panel", desc: "Same modes as the web app, next to the page you're reading." },
      { icon: Bookmark, title: "Same drawer", desc: "Notes saved from the extension also show up in the web app." },
    ],
    video: "Code from a page of notes, analyzed without leaving the page.",
    status: "Coming soon",
    add: "Add to Chrome",
    soon: "Not on the Chrome Web Store yet",
  },
};

const BUTTON =
  "inline-flex h-12 items-center justify-center gap-2.5 rounded-lg border border-rule-strong bg-surface px-6 text-base font-medium";

export default function ExtensionSection() {
  const { language } = useLanguage();
  const t = COPY[language === "en" ? "en" : "it"];

  return (
    <section id="estensione" className="scroll-mt-16 bg-page py-20 md:py-28">
      <div className="container mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[2fr_3fr] lg:gap-16">
        <div>
          <Scene3D
            name="extension"
            poster={extension}
            sizes="176px"
            className="-ml-3 mb-4 w-44 cursor-pointer"
          />
          {!CHROME_STORE_URL && (
            <p className="mb-4 flex w-fit items-center gap-2 rounded-md border border-rule bg-raised px-2.5 py-1 text-sm font-medium text-ink-2">
              <Clock size={15} strokeWidth={1.5} /> {t.status}
            </p>
          )}
          <h2 className="mb-4 text-[clamp(1.75rem,3.4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">
            {t.title}
          </h2>
          <p className="mb-8 text-base leading-relaxed text-ink-2 sm:text-lg">{t.subtitle}</p>

          <ul className="mb-8 space-y-5">
            {t.perks.map((p) => (
              <li key={p.title} className="flex gap-3">
                <p.icon size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-muted" />
                <div>
                  <p className="font-medium text-ink">{p.title}</p>
                  <p className="text-[15px] leading-relaxed text-ink-2">{p.desc}</p>
                </div>
              </li>
            ))}
          </ul>

          {CHROME_STORE_URL ? (
            <a href={CHROME_STORE_URL} target="_blank" rel="noopener noreferrer" className={`${BUTTON} text-ink transition-colors hover:bg-raised`}>
              <ChromeLogo className="h-4 w-4" /> {t.add}
            </a>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="button" disabled className={`${BUTTON} cursor-not-allowed text-muted`}>
                <ChromeLogo className="h-4 w-4" /> {t.add}
              </button>
              <span className="text-sm text-muted">{t.soon}</span>
            </div>
          )}
        </div>

        <DemoVideo name="extension" caption={t.video} />
      </div>
    </section>
  );
}
