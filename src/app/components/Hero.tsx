"use client";

import React from "react";
import { motion } from "framer-motion";
import { useSupabaseSession } from "@/lib/auth";
import { useLanguage } from "@/context/LanguageContext";
import HeroCodeBackground from "./HeroCodeBackground";
import DemoVideo from "./DemoVideo";
import Scene3D from "./scene3d/Scene3D";
import braceLeft from "@/assets/3d/brace-left.webp";
import braceRight from "@/assets/3d/brace-right.webp";

const COPY = {
  it: {
    titleA: "Trova l'errore nel codice",
    titleB: "e capisci perché succede",
    subtitle:
      "Incolla il codice: Semplycode trova gli errori, ti dice in che riga sono e perché succedono, e propone la correzione. In italiano, in più di 20 linguaggi.",
    ctaPrimary: "Prova gratis",
    ctaSecondary: "Vedi come funziona",
    proof: "Piano gratuito con 30 crediti al mese, circa 6 analisi",
    video: "Incolli il codice, leggi l'errore con la sua riga, applichi la correzione.",
  },
  en: {
    titleA: "Find the bug in your code",
    titleB: "and see why it happens",
    subtitle:
      "Paste your code: Semplycode finds the errors, tells you which line they're on and why they happen, and suggests the fix. In plain language, across 20+ programming languages.",
    ctaPrimary: "Try it free",
    ctaSecondary: "See how it works",
    proof: "Free plan with 30 credits a month, about 6 analyses",
    video: "Paste the code, read the error with its line, apply the fix.",
  },
};

const Hero = () => {
  const { status } = useSupabaseSession();
  const { language } = useLanguage();
  const t = COPY[language === "en" ? "en" : "it"];

  // Una sola entrata al caricamento: il contenuto sale di poco e appare.
  // Con "riduci movimento" attivo, MotionConfig (layout) toglie lo spostamento.
  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  // Le graffe arrivano dai lati e si fermano attorno al titolo.
  // Poi si girano verso il puntatore; un clic fa fare loro un giro.
  const hug = (from: number) => ({
    initial: { opacity: 0, x: from },
    animate: { opacity: 1, x: 0 },
    transition: { duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] as const },
  });
  // Metà larghezza del titolo (5.8em, uguale nelle due lingue) più un respiro: segue il clamp() del corpo.
  const braceInset = "calc(50% + min(30.2vw, 418px) + 20px)";
  const brace = "absolute -top-10 hidden w-[min(11.5vw,176px)] select-none min-[1120px]:block";

  const goToApp = () => {
    window.location.href = status === "authenticated" ? "/chat" : "/login";
  };

  return (
    <section className="relative overflow-hidden bg-page pt-28 sm:pt-32 lg:pt-36 pb-16 sm:pb-20 lg:pb-28">
      {/* File di codice veri ai lati del titolo (decorativo, aria-hidden) */}
      <HeroCodeBackground />

      <div className="container relative z-10 mx-auto max-w-5xl 2xl:max-w-6xl">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-0">
          <div className="relative mb-6">
            <div className={brace} style={{ right: braceInset }}>
              <motion.div {...hug(-72)}>
                <Scene3D name="brace-left" poster={braceLeft} />
              </motion.div>
            </div>
            <div className={brace} style={{ left: braceInset }}>
              <motion.div {...hug(72)}>
                <Scene3D name="brace-right" poster={braceRight} />
              </motion.div>
            </div>
            <motion.h1
              {...enter(0)}
              className="text-[clamp(2.25rem,5.2vw,4.5rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
            >
              {t.titleA}
              <br />
              {t.titleB}
            </motion.h1>
          </div>

          <motion.p
            {...enter(0.06)}
            className="mx-auto mb-10 max-w-[36rem] text-base leading-relaxed text-ink-2 sm:text-lg"
          >
            {t.subtitle}
          </motion.p>

          <motion.div {...enter(0.12)} className="flex flex-col items-center justify-center gap-3 xs:flex-row">
            <button
              type="button"
              onClick={goToApp}
              className="inline-flex h-12 w-full items-center justify-center rounded-lg bg-brand px-6 text-base font-medium text-on-brand hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] xs:w-auto"
            >
              {t.ctaPrimary}
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById("come-funziona")?.scrollIntoView({ behavior: "smooth" })
              }
              className="inline-flex h-12 w-full items-center justify-center rounded-lg border border-rule-strong bg-surface px-6 text-base font-medium text-ink hover:bg-raised transition-colors xs:w-auto"
            >
              {t.ctaSecondary}
            </button>
          </motion.div>

          <motion.p {...enter(0.18)} className="mt-6 text-sm text-muted">
            {t.proof}
          </motion.p>
        </div>

        <motion.div {...enter(0.24)} className="mx-auto mt-14 max-w-[960px] px-4 text-center sm:mt-16 sm:px-0">
          <DemoVideo name="main" caption={t.video} />
        </motion.div>
      </div>
    </section>
  );
};

export default Hero;
