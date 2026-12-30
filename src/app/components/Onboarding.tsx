"use client";

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, ArrowRight, ArrowLeft } from 'lucide-react';
import { useLanguage } from "@/context/LanguageContext";

/** Flag una-tantum: il tour parte solo al primo accesso all'editor. */
export const ONBOARDING_KEY = 'semplycode:onboard:chat:v1';

export type TourStepId = 'editor' | 'composer' | 'modes' | 'upload' | 'report' | 'history';

interface OnboardingProps {
  onClose?: () => void;
  /**
   * Chiamata prima di cercare l'elemento di uno step: su mobile la chat mostra
   * il pannello che lo contiene (Editor o Chat AI), altrimenti resterebbe nascosto.
   */
  onStep?: (id: TourStepId) => void;
}

interface TourStep {
  id: TourStepId;
  /** Selettore CSS (anche multipli separati da virgola): si usa il primo visibile. */
  target: string;
  title: string;
  desc: string;
  /** Variante senza scorciatoie da tastiera, per touch/mobile. */
  touchDesc?: string;
}

const STEPS_IT: TourStep[] = [
  {
    id: 'editor',
    target: '[data-tour="editor"]',
    title: 'Incolla il codice qui',
    desc: 'Editor con rilevamento automatico del linguaggio. Incolla e l’analisi parte da sola, oppure premi Ctrl+Invio.',
    touchDesc: 'Editor con rilevamento automatico del linguaggio. Incolla il codice e l’analisi parte da sola.',
  },
  {
    id: 'composer',
    target: '[data-tour="composer-center"],[data-tour="composer-bottom"]',
    title: 'Chiedi all’AI',
    desc: 'Scrivi qui domande sul codice: l’input parte al centro e scende in fondo al primo invio. Invio per mandare, Shift+Invio per andare a capo.',
    touchDesc: 'Scrivi qui domande sul codice: l’input parte al centro e scende in fondo al primo invio.',
  },
  {
    id: 'modes',
    target: '[data-tour="modes"]',
    title: 'Modalità di analisi',
    desc: 'Correzione (solo fix minimi), Revisione (qualità e best practice), Creazione (guida passo-passo) e altre analisi nello stesso menu.',
  },
  {
    id: 'upload',
    target: '[data-tour="upload"]',
    title: 'File, cartelle, ZIP, GitHub',
    desc: 'Con più file aperti il report li analizza insieme, relazioni comprese. Quanti ne carichi dipende dal piano: 1 con Free, 3 con Starter, 5 con Pro.',
  },
  {
    id: 'report',
    target: '[data-tour="report"]',
    title: 'Report con riga cliccabile',
    desc: 'Errori con riga evidenziata nell’editor, blocchi codice con Copia, Applica al file attivo e Salva nel Cassetto.',
  },
  {
    id: 'history',
    target: '[data-tour="history"]',
    title: 'Cronologia e progetti',
    desc: 'Le chat si salvano da sole: cercale, rinominale o organizzale in progetti dalla barra laterale.',
  },
];

const STEPS_EN: TourStep[] = [
  {
    id: 'editor',
    target: '[data-tour="editor"]',
    title: 'Paste your code here',
    desc: 'Editor with automatic language detection. Paste and the analysis starts on its own, or press Ctrl+Enter.',
    touchDesc: 'Editor with automatic language detection. Paste your code and the analysis starts on its own.',
  },
  {
    id: 'composer',
    target: '[data-tour="composer-center"],[data-tour="composer-bottom"]',
    title: 'Ask the AI',
    desc: 'Type questions about the code here: the input starts centered and moves to the bottom on first send. Enter to send, Shift+Enter for a new line.',
    touchDesc: 'Type questions about the code here: the input starts centered and moves to the bottom on first send.',
  },
  {
    id: 'modes',
    target: '[data-tour="modes"]',
    title: 'Analysis modes',
    desc: 'Correction (minimal fixes only), Revision (quality & best practices), Creation (step-by-step guide) and more analyses in the same menu.',
  },
  {
    id: 'upload',
    target: '[data-tour="upload"]',
    title: 'Files, folders, ZIP, GitHub',
    desc: 'With several files open, the report analyzes them together, relations included. How many depends on your plan: 1 on Free, 3 on Starter, 5 on Pro.',
  },
  {
    id: 'report',
    target: '[data-tour="report"]',
    title: 'Report with clickable lines',
    desc: 'Errors with the line highlighted in the editor, code blocks with Copy, Apply to the active file and Save to the Drawer.',
  },
  {
    id: 'history',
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

const VIEW_MARGIN = 12;
const SPOT_PAD = 8;
const TIP_GAP = 12;
const TIP_MAX_W = 340;

/** Rettangolo dell'elemento; per `display: contents` l'unione dei figli visibili. */
function rectOf(el: Element): Box | null {
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return null;
  if (style.display === 'contents') {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const child of Array.from(el.children)) {
      const c = rectOf(child);
      if (!c) continue;
      l = Math.min(l, c.left);
      t = Math.min(t, c.top);
      r = Math.max(r, c.left + c.width);
      b = Math.max(b, c.top + c.height);
    }
    return l === Infinity ? null : { left: l, top: t, width: r - l, height: b - t };
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/**
 * Parte dell'elemento davvero visibile: ritagliata dai contenitori con overflow
 * (es. barra laterale chiusa) e dal viewport. Null se ne resta troppo poco.
 */
function visibleBox(el: Element): Box | null {
  const r = rectOf(el);
  if (!r) return null;
  let l = r.left, t = r.top, rt = r.left + r.width, b = r.top + r.height;
  let fixed = getComputedStyle(el).position === 'fixed';
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (!fixed) {
      const pr = p.getBoundingClientRect();
      if (s.overflowX !== 'visible') { l = Math.max(l, pr.left); rt = Math.min(rt, pr.right); }
      if (s.overflowY !== 'visible') { t = Math.max(t, pr.top); b = Math.min(b, pr.bottom); }
    }
    if (s.position === 'fixed') fixed = true;
  }
  l = Math.max(l, 0);
  t = Math.max(t, 0);
  rt = Math.min(rt, window.innerWidth);
  b = Math.min(b, window.innerHeight);
  if (rt - l < 16 || b - t < 16) return null;
  return { left: l, top: t, width: rt - l, height: b - t };
}

function findTarget(selector: string): { el: Element; box: Box } | null {
  try {
    for (const el of Array.from(document.querySelectorAll(selector))) {
      const box = visibleBox(el);
      if (box) return { el, box };
    }
  } catch {
    // selettore non valido
  }
  return null;
}

/** Riquadro dello spotlight: target + margine, sempre dentro il viewport. */
function spotlightBox(b: Box): Box {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.max(4, b.left - SPOT_PAD);
  const top = Math.max(4, b.top - SPOT_PAD);
  const right = Math.min(vw - 4, b.left + b.width + SPOT_PAD);
  const bottom = Math.min(vh - 4, b.top + b.height + SPOT_PAD);
  return { left, top, width: right - left, height: bottom - top };
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));

/** Posizione del tooltip: sotto, sopra, a destra, a sinistra o dentro il target. */
function placeTip(box: Box | null, tipW: number, tipH: number, vw: number, vh: number) {
  const clampX = (x: number) => clamp(x, VIEW_MARGIN, vw - tipW - VIEW_MARGIN);
  const clampY = (y: number) => clamp(y, VIEW_MARGIN, vh - tipH - VIEW_MARGIN);
  if (!box) return { left: clampX((vw - tipW) / 2), top: clampY((vh - tipH) / 2) };
  const bottom = box.top + box.height;
  const right = box.left + box.width;
  if (vh - bottom - TIP_GAP - VIEW_MARGIN >= tipH) return { left: clampX(box.left), top: bottom + TIP_GAP };
  if (box.top - TIP_GAP - VIEW_MARGIN >= tipH) return { left: clampX(box.left), top: box.top - TIP_GAP - tipH };
  if (vw - right - TIP_GAP - VIEW_MARGIN >= tipW) return { left: right + TIP_GAP, top: clampY(box.top) };
  if (box.left - TIP_GAP - VIEW_MARGIN >= tipW) return { left: box.left - TIP_GAP - tipW, top: clampY(box.top) };
  // Target grande quanto lo schermo (es. editor su mobile): tooltip in basso, dentro.
  return { left: clampX(box.left + (box.width - tipW) / 2), top: clampY(bottom - tipH - 16) };
}

function isTouchLayout() {
  try {
    return !window.matchMedia('(min-width: 768px)').matches || window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export default function Onboarding({ onClose, onStep }: OnboardingProps) {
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
  // Spotlight (null = nessun target visibile: tooltip al centro, senza saltare lo step).
  const [box, setBox] = useState<Box | null>(null);
  // Il tooltip resta invisibile finché lo step non è stato misurato: niente salti.
  const [ready, setReady] = useState(false);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [tipH, setTipH] = useState(240);
  const [touch, setTouch] = useState(isTouchLayout);
  const closedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const onStepRef = useRef(onStep);
  const onCloseRef = useRef(onClose);
  const total = STEPS.length;
  const cur = STEPS[step];

  useLayoutEffect(() => {
    onStepRef.current = onStep;
    onCloseRef.current = onClose;
  });

  const finish = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* storage non disponibile */ }
    onCloseRef.current?.();
  };

  const goTo = (i: number) => {
    if (i < 0 || i >= total || i === step) return;
    setReady(false);
    setStep(i);
  };
  const goNext = () => (step + 1 < total ? goTo(step + 1) : finish());
  const goPrev = () => goTo(step - 1);

  const actionsRef = useRef({ finish, goNext, goPrev });
  useLayoutEffect(() => {
    actionsRef.current = { finish, goNext, goPrev };
  });

  // Risolve lo step sull'elemento reale: prepara il pannello, aspetta che il
  // target compaia, lo porta in vista e lo misura. Se non c'è, lo step resta
  // (tooltip centrato): mai salti silenziosi, così Indietro e il contatore tornano.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const selector = STEPS[step].target;

    const measure = () => {
      if (cancelled) return;
      const found = findTarget(selector);
      setBox(found ? spotlightBox(found.box) : null);
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setTouch(isTouchLayout());
    };
    const scheduleMeasure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };

    // Passando da desktop a mobile (o viceversa) il pannello giusto va rimostrato.
    const onResize = () => {
      onStepRef.current?.(STEPS[step].id);
      scheduleMeasure();
      // Il cambio pannello fa ripartire le animazioni di layout: rimisura a fine corsa.
      timers.push(setTimeout(measure, 200), setTimeout(measure, 650));
    };

    onStepRef.current?.(STEPS[step].id);

    let tries = 0;
    const locate = () => {
      if (cancelled) return;
      const found = findTarget(selector);
      if (!found && tries++ < 12) {
        timers.push(setTimeout(locate, 80));
        return;
      }
      if (found) {
        const r = found.el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) {
          try { found.el.scrollIntoView({ block: 'nearest' }); } catch { /* ignore */ }
        }
      }
      measure();
      setReady(true);
      // Le animazioni di layout (composer, sidebar) finiscono dopo: rimisura.
      timers.push(setTimeout(measure, 350), setTimeout(measure, 900));
    };
    timers.push(setTimeout(locate, 30));

    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', scheduleMeasure, true);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [step, STEPS]);

  // Tastiera: Esc chiude, frecce navigano, Tab resta dentro il tour.
  // In cattura su window, così Esc non arriva anche agli handler della chat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        actionsRef.current.finish();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'ArrowRight') actionsRef.current.goNext();
        else actionsRef.current.goPrev();
        return;
      }
      if (e.key === 'Tab') {
        const root = dialogRef.current;
        if (!root) return;
        const items = Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled])'));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (!root.contains(active)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Focus sul pulsante principale a ogni step; alla chiusura torna dov'era.
  useEffect(() => {
    if (ready) nextBtnRef.current?.focus({ preventScroll: true });
  }, [ready, step]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => {
      try { previous?.focus?.({ preventScroll: true }); } catch { /* ignore */ }
    };
  }, []);

  const desc = (touch && cur.touchDesc) || cur.desc;
  const tipW = Math.min(TIP_MAX_W, viewport.w - VIEW_MARGIN * 2);
  // Altezza reale del tooltip: dipende da testo e larghezza.
  useLayoutEffect(() => {
    const h = tipRef.current?.offsetHeight;
    if (h) setTipH((prev) => (Math.abs(h - prev) > 1 ? h : prev));
  }, [cur.title, desc, tipW, step]);
  const pos = placeTip(box, tipW, tipH, viewport.w, viewport.h);
  const descId = 'semplycode-tour-desc';

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label={t.dialogLabel}
      aria-describedby={descId}
    >
      {box ? (
        <div
          className="absolute rounded-xl border-2 border-brand shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] pointer-events-none"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/65" />
      )}

      <button
        onClick={finish}
        aria-label={t.closeTour}
        className="absolute right-3 top-3 z-10 w-9 h-9 rounded-full bg-raised text-ink-2 hover:text-ink flex items-center justify-center transition-colors"
      >
        <X size={16} />
      </button>

      <div
        ref={tipRef}
        className={`absolute transition-opacity duration-200 ${ready ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        style={{ left: pos.left, top: pos.top, width: tipW }}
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
            <p id={descId} className="text-sm text-ink-2 leading-relaxed mb-4">{desc}</p>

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
                  ref={nextBtnRef}
                  onClick={goNext}
                  className="key key-brand key-sm inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium"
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
