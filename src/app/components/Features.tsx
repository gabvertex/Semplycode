'use client';

import React from 'react';
import { useLanguage } from '@/context/LanguageContext';
import DemoVideo from './DemoVideo';
import Scene3D from './scene3d/Scene3D';
import drawer from '@/assets/3d/drawer.webp';

const COPY = {
  it: {
    title: 'Guardalo al lavoro',
    subtitle: 'Tre cose che fai nella stessa chat, registrate dall’app.',
    rows: [
      {
        video: 'files',
        title: 'Trova l’errore anche tra più file',
        text: 'Se il risultato sbagliato nasce in un altro file, l’analisi li legge insieme e ti dice quale aprire e a che riga.',
        caption: 'Tre file caricati: l’errore è in sconto.js, riga 2.',
      },
      {
        video: 'question',
        title: 'Chiedi quello che non ti torna',
        text: 'Dopo la correzione continui a fare domande. La chat ha già davanti il tuo codice, quindi non devi spiegarlo di nuovo.',
        caption: 'Una domanda sul carrello vuoto, dopo la correzione.',
      },
      {
        video: 'agent',
        title: 'Passa il resto a un agente',
        text: 'Se usi AgentCloud, un tuo agente riceve l’analisi e ne ricava un messaggio di commit, la documentazione o una lista di attività.',
        caption: 'L’agente scrive il messaggio di commit nella stessa chat.',
      },
    ],
    drawerTitle: 'Quello che impari resta nel cassetto',
    drawerText:
      'Salva una spiegazione e la ritrovi con il suo codice, già divisa per categoria. Quando la ripassi, un mini-quiz controlla se la ricordi: se rispondi bene torna più avanti, se sbagli torna presto.',
    drawerCaption: 'Il mini-quiz di ripasso su una nota salvata.',
  },
  en: {
    title: 'See it at work',
    subtitle: 'Three things you do in the same chat, recorded from the app.',
    rows: [
      {
        video: 'files',
        title: 'Finds the bug across files',
        text: 'When a wrong result starts in another file, the analysis reads them together and tells you which one to open and at which line.',
        caption: 'Three files uploaded: the bug is in discount.js, line 2.',
      },
      {
        video: 'question',
        title: 'Ask about what doesn’t add up',
        text: 'After the fix you keep asking. The chat already has your code in front of it, so you don’t explain it again.',
        caption: 'A question about the empty cart, after the fix.',
      },
      {
        video: 'agent',
        title: 'Hand the rest to an agent',
        text: 'If you use AgentCloud, one of your agents gets the analysis and turns it into a commit message, documentation or a to-do list.',
        caption: 'The agent writes the commit message in the same chat.',
      },
    ],
    drawerTitle: 'What you learn stays in the drawer',
    drawerText:
      'Save an explanation and find it again with its code, already sorted by category. When you review it, a mini-quiz checks whether you remember: get it right and it comes back later, get it wrong and it comes back soon.',
    drawerCaption: 'The review mini-quiz on a saved note.',
  },
} as const;

const h2 = 'mb-4 text-[clamp(1.75rem,3.4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-ink text-balance';

const Features = () => {
  const { language } = useLanguage();
  const t = COPY[language === 'en' ? 'en' : 'it'];

  return (
    <>
      <section id="funzionalita" className="scroll-mt-16 bg-page py-20 md:py-28">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl md:mb-16">
            <h2 className={h2}>{t.title}</h2>
            <p className="text-base leading-relaxed text-ink-2 sm:text-lg">{t.subtitle}</p>
          </div>

          <div className="space-y-16 md:space-y-24">
            {t.rows.map((row, i) => (
              <div key={row.video} className={`grid items-center gap-8 lg:gap-16 ${i % 2 ? 'lg:grid-cols-[3fr_2fr]' : 'lg:grid-cols-[2fr_3fr]'}`}>
                <div className={i % 2 ? 'lg:order-2' : ''}>
                  <h3 className="mb-3 text-xl font-semibold text-ink sm:text-2xl">{row.title}</h3>
                  <p className="text-[15px] leading-relaxed text-ink-2 sm:text-base">{row.text}</p>
                </div>
                <DemoVideo
                  name={row.video}
                  caption={row.caption}
                  className={i % 2 ? 'lg:order-1' : ''}
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="cassetto" className="scroll-mt-16 bg-page py-20 md:py-28">
        <div className="container mx-auto max-w-6xl">
          <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className={h2}>{t.drawerTitle}</h2>
              <p className="text-base leading-relaxed text-ink-2 sm:text-lg">{t.drawerText}</p>
            </div>
            <Scene3D
              name="drawer"
              poster={drawer}
              sizes="(min-width: 640px) 440px, 80vw"
              className="mx-auto w-full max-w-[440px] cursor-pointer drop-shadow-[0_0_1px_rgba(15,23,42,0.45)]"
            />
          </div>
          <DemoVideo name="quiz" caption={t.drawerCaption} className="mx-auto mt-12 max-w-[840px] md:mt-16" />
        </div>
      </section>
    </>
  );
};

export default Features;
