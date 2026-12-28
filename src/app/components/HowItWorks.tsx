'use client';

import React from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import Scene3D from './scene3d/Scene3D';
import step1 from '@/assets/3d/step-1.webp';
import step2 from '@/assets/3d/step-2.webp';
import step3 from '@/assets/3d/step-3.webp';

// Stessa lastra in tre momenti: codice, riga sbagliata, riga corretta.
const STEPS_3D = [
  { name: 'step-1', poster: step1 },
  { name: 'step-2', poster: step2 },
  { name: 'step-3', poster: step3 },
] as const;

type Step = { title: string; desc: string; slug: string };

const COPY: Record<'it' | 'en', { title: string; subtitle: string; guide: string; cta: string; steps: Step[] }> = {
  it: {
    title: 'Incolla il codice, ricevi la correzione spiegata',
    subtitle: 'Tre passi, sempre gli stessi.',
    guide: 'Leggi la guida',
    cta: 'Prova la demo',
    steps: [
      {
        title: 'Incolla o carica',
        desc: "Un frammento, i tuoi file o un file da GitHub. Il linguaggio viene riconosciuto da solo.",
        slug: 'paste-or-upload',
      },
      {
        title: "Leggi l'analisi",
        desc: 'Ogni errore ha la sua riga e il suo perché. Con Correzione guardi solo gli errori, con Revisione anche nomi, duplicazioni e sicurezza.',
        slug: 'analysis',
      },
      {
        title: 'Applica e continua',
        desc: 'Vedi cosa cambia prima di confermare. Poi copi il codice, lo condividi o lo salvi per ripassarlo.',
        slug: 'apply-and-continue',
      },
    ],
  },
  en: {
    title: 'Paste your code, get the fix explained',
    subtitle: 'Three steps, always the same.',
    guide: 'Read the guide',
    cta: 'Try the demo',
    steps: [
      {
        title: 'Paste or upload',
        desc: 'A snippet, your files or a file from GitHub. The language is detected for you.',
        slug: 'paste-or-upload',
      },
      {
        title: 'Read the analysis',
        desc: 'Each error comes with its line and its reason. Correction looks at errors only, Revision also at naming, duplication and security.',
        slug: 'analysis',
      },
      {
        title: 'Apply and keep going',
        desc: 'See what changes before you confirm. Then copy the code, share it or save it to review later.',
        slug: 'apply-and-continue',
      },
    ],
  },
};

const HowItWorks = () => {
  const { language } = useLanguage();
  const t = COPY[language === 'en' ? 'en' : 'it'];

  return (
    <section id="come-funziona" className="scroll-mt-16 bg-page py-20 md:py-28">
      <div className="container mx-auto max-w-6xl">
        <div className="mb-12 max-w-2xl md:mb-16">
          <h2 className="mb-4 text-[clamp(1.75rem,3.4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink text-balance">
            {t.title}
          </h2>
          <p className="text-base leading-relaxed text-ink-2 sm:text-lg">{t.subtitle}</p>
        </div>

        {/* I tre passi sono una sequenza: numerati come righe di codice */}
        <ol className="grid grid-cols-1 gap-12 md:grid-cols-3 md:gap-16">
          {t.steps.map((step, i) => (
            <li
              key={step.slug}
              className="flex flex-col"
            >
              <span className="mb-5 font-mono text-sm tabular-nums text-muted">{i + 1}</span>
              <Scene3D {...STEPS_3D[i]} sizes="280px" className="mb-6 w-full max-w-[280px]" replayOnHover />
              <h3 className="mb-3 text-lg font-semibold text-ink">{step.title}</h3>
              <p className="mb-5 text-[15px] leading-relaxed text-ink-2">{step.desc}</p>
              <Link
                href={`/guide/${step.slug}`}
                className="mt-auto self-start rounded text-sm font-medium text-brand-ink underline decoration-brand-rule underline-offset-4 hover:decoration-current transition-colors"
              >
                {t.guide}
              </Link>
            </li>
          ))}
        </ol>

        <div className="mt-12">
          <a
            href="#demo"
            className="inline-flex h-11 items-center rounded-lg border border-rule-strong bg-surface px-5 text-sm font-medium text-ink hover:bg-raised transition-colors"
          >
            {t.cta}
          </a>
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
