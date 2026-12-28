"use client";

import { useEffect, useRef, useState } from 'react';
import { X, ArrowRight, ArrowLeft } from 'lucide-react';
import { useLanguage } from "@/context/LanguageContext";

/** Flag una-tantum: il tour parte solo al primo accesso all'editor. */
export const ONBOARDING_KEY = 'semplycode:onboard:chat:v1';

interface OnboardingProps {
  onClose?: () => void;
}

interface TourStep {
  /** Selettore CSS (anche multipli separati da virgola): si usa il primo visibile. */
  target: string;
  title: string;
  desc: string;
}

const STEPS_IT: TourStep[] = [
  {
    target: '[data-tour="editor"]',
    title: 'Incolla il codice qui',
    desc: 'Editor con rilevamento automatico del linguaggio. Incolla e l\u2019analisi parte da sola, oppure premi Ctrl+Invio.',
  },
  {
    target: '[data-tour="composer-center"],[data-tour="composer-bottom"]',
    title: 'Chiedi all\u2019AI',
    desc: 'Scrivi qui domande sul codice: l\u2019input parte al centro e scende in fondo al primo invio. Invio per mandare, Shift+Invio per andare a capo.',
  },
  {
    target: '[data-tour="modes"]',
    title: 'Modalit\u00e0 di analisi',
    desc: 'Correzione (solo fix minimi), Revisione (qualit\u00e0 e best practice), Creazione (guida passo-passo) + altre analisi nel menu Altro.',
  },
  {
    target: '[data-tour="upload"]',
    title: 'File, cartelle, ZIP, GitHub',
    desc: 'Con pi\u00f9 file aperti il report li analizza insieme, relazioni comprese. Quanti ne carichi dipende dal piano: 1 con Free, 3 con Starter, 5 con Pro.',
  },
  {
    target: '[data-tour="report"]',
    title: 'Report con riga cliccabile',
    desc: 'Errori con riga evidenziata nell\u2019editor, blocchi codice con Copia, Applica al file attivo e Salva nel Cassetto.',
  },
  {
    target: '[data-tour="history"]',
    title: 'Cronologia e progetti',
    desc: 'Le chat si salvano da sole: cercale, rinominale o organizzale in progetti dalla barra laterale.',
  },
];

const STEPS_EN: TourStep[] = [
  {
    target: '[data-tour="editor"]',
    title: 'Paste your code here',
    desc: 'Editor with automatic language detection. Paste and the analysis starts on its own, or press Ctrl+Enter.',
  },
  {
    target: '[data-tour="composer-center"],[data-tour="composer-bottom"]',
    title: 'Ask the AI',
    desc: 'Type questions about the code here: the input starts centered and moves to the bottom on first send. Enter to send, Shift+Enter for a new line.',
  },
  {
    target: '[data-tour="modes"]',
    title: 'Analysis modes',
    desc: 'Correction (minimal fixes only), Revision (quality & best practices), Creation (step-by-step guide) + more analyses in the More menu.',
  },
  {
    target: '[data-tour="upload"]',
    title: 'Files, folders, ZIP, GitHub',
    desc: 'With several files open, the report analyzes them together, relations included. How many depends on your plan: 1 on Free, 3 on Starter, 5 on Pro.',
  },
  {
    target: '[data-tour="report"]',
    title: 'Report with clickable lines',
    desc: 'Errors with the line highlighted in the editor, code blocks with Copy, Apply to the active file and Save to the Drawer.',
  },
  {
    target: '[data-tour="history"]',
    title: 'History and projects',
    desc: 'Chats save themselves: search, rename or organize them into projects from the sidebar.',
  },
];

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(selector: string): Element | null {
  try {
    const els = Array.from(document.querySelectorAll(selector));
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width > 48 && r.height > 28 && r.bottom > 0 && r.top < window.innerHeight) {
        return el;
      }
    }
  } catch {
    // selettore non valido: nessuno step
  }
  return null;
}

export default function Onboarding({ onClose }: OnboardingProps) {
  const { language } = useLanguage();
  const STEPS = language === "en" ? STEPS_EN : STEPS_IT;
  const t = {
    it: {
      dialogLabel: "Tour guidato",
      closeTour: "Chiudi tour",
      skip: "Salta",
      back: "Indietro",
      next: "Avanti",
      start: "Inizia",
      step: "Passo",
    },
    en: {
      dialogLabel: "Guided tour",
      closeTour: "Close tour",
      skip: "Skip",
      back: "Back",
      next: "Next",
      start: "Start",
      step: "Step",
    },
  }[language];
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [place, setPlace] = useState<'below' | 'above' | 'center'>('below');
  const closedRef = useRef(false);
  const stepRef = useRef(0);
  const total = STEPS.length;

  const finish = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* storage non disponibile */ }
    onClose?.();
  };
  const finishRef = useRef(finish);
  // Prima dell'effetto dello step, che legge entrambi i ref.
  useEffect(() => {
    stepRef.current = step;
    finishRef.current = finish;
  });

  // Risolve lo step corrente sull'elemento reale: scroll, misura, posiziona.
  // Gli step senza target visibile (es. pannello nascosto su mobile) vengono saltati.
  useEffect(() => {
    let cancelled = false;
    let t1: ReturnType<typeof setTimeout> | undefined;
    let t2: ReturnType<typeof setTimeout> | undefined;

    const el = findVisibleTarget(STEPS[step].target);
    if (!el) {
      t1 = setTimeout(() => {
        if (cancelled) return;
        if (stepRef.current + 1 < STEPS.length) setStep(stepRef.current + 1);
        else finishRef.current();
      }, 60);
      return () => { cancelled = true; if (t1) clearTimeout(t1); };
    }

    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* ignore */ }

    const measure = () => {
      if (cancelled) return;
      const target = findVisibleTarget(STEPS[stepRef.current].target);
      if (!target) {
        if (stepRef.current + 1 < STEPS.length) setStep(stepRef.current + 1);
        else finishRef.current();
        return;
      }
      const r = target.getBoundingClientRect();
      const pad = 8;
      const b: Box = {
        top: Math.max(8, r.top - pad),
        left: Math.max(8, r.left - pad),
        width: Math.min(r.width + pad * 2, window.innerWidth - 16),
        height: r.height + pad * 2,
      };
      setBox(b);
      const tipH = 280;
      if (window.innerHeight - (b.top + b.height) > tipH + 16) setPlace('below');
      else if (b.top > tipH + 16) setPlace('above');
      else setPlace('center');
    };

    t1 = setTimeout(measure, 450);
    t2 = setTimeout(measure, 1400); // seconda misura dopo il layout definitivo
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelled = true;
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step, STEPS]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const goNext = () => {
    if (step + 1 < total) {
      setBox(null);
      setStep(step + 1);
    } else {
      finish();
    }
  };
  const goPrev = () => {
    if (step > 0) {
      setBox(null);
      setStep(step - 1);
    }
  };

  const cur = STEPS[step];
  const tipWidth = 340;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const tipLeft = box
    ? Math.max(12, Math.min(box.left, vw - tipWidth - 12))
    : Math.max(12, (vw - tipWidth) / 2);

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={t.dialogLabel}>
      {box && place !== 'center' ? (
        <div
          className="absolute rounded-xl border-2 border-brand transition-colors duration-300 shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/65" onClick={finish} />
      )}

      <button
        onClick={finish}
        aria-label={t.closeTour}
        className="absolute right-4 top-4 w-9 h-9 rounded-full bg-raised text-ink-2 hover:text-ink flex items-center justify-center transition-colors"
      >
        <X size={16} />
      </button>

      <div
        className="absolute"
        style={
          place === 'center' || !box
            ? { left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: `min(${tipWidth}px, calc(100vw - 24px))` }
            : place === 'below'
              ? { left: tipLeft, top: box.top + box.height + 12, width: `min(${tipWidth}px, calc(100vw - 24px))` }
              : { left: tipLeft, top: Math.max(12, box.top - 12), transform: 'translateY(-100%)', width: `min(${tipWidth}px, calc(100vw - 24px))` }
        }
      >
        <div className="bg-surface rounded-2xl border border-rule shadow-[0_8px_24px_rgba(0,0,0,0.12)] overflow-hidden">
          <div className="h-1 bg-raised">
            <div
              className="h-full origin-left bg-brand transition-transform duration-300"
              style={{ transform: `scaleX(${(step + 1) / total})` }}
            />
          </div>
          <div className="p-5">
            <span className="font-mono text-xs tabular-nums text-muted">
              {t.step} {step + 1} / {total}
            </span>
            <h3 className="text-base font-semibold text-ink mt-1 mb-1.5">{cur.title}</h3>
            <p className="text-sm text-ink-2 leading-relaxed mb-4">{cur.desc}</p>

            <div className="flex items-center justify-between gap-3">
              <button
                onClick={finish}
                className="h-9 rounded-lg px-3 text-sm text-ink-2 hover:bg-raised hover:text-ink transition-colors"
              >
                {t.skip}
              </button>
              <div className="flex items-center gap-2">
                {step > 0 && (
                  <button
                    onClick={goPrev}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-rule-strong px-3 text-sm font-medium text-ink hover:bg-raised transition-colors"
                  >
                    <ArrowLeft size={14} /> {t.back}
                  </button>
                )}
                <button
                  onClick={goNext}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-medium text-on-brand hover:opacity-90 transition-opacity"
                >
                  {step < total - 1 ? <>{t.next} <ArrowRight size={14} /></> : t.start}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
