"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import Scene3D from "@/app/components/scene3d/Scene3D";
import { useLanguage } from "@/context/LanguageContext";
import step1 from "@/assets/3d/step-1.webp";
import step2 from "@/assets/3d/step-2.webp";
import step3 from "@/assets/3d/step-3.webp";

const SLUGS = ["paste-or-upload", "analysis", "apply-and-continue"];
const STEPS_3D = [
  { name: "step-1", poster: step1 },
  { name: "step-2", poster: step2 },
  { name: "step-3", poster: step3 },
] as const;

type Guide = {
  step: number;
  title: string;
  intro: string;
  sections: { h: string; p: string; bullets?: string[]; code?: string }[];
  checklist: string[];
  resources: { label: string; href: string }[];
  cta: string;
};

// Limiti reali: src/lib/planLimits.ts. Se cambiano là, aggiorna qui.
const guides: Record<string, { it: Guide; en: Guide }> = {
  "paste-or-upload": {
    it: {
      step: 1,
      title: "Incolla o carica il codice",
      intro: "Puoi dare il codice a Semplycode in tre modi. Il report è lo stesso: scegli quello che ti viene più comodo.",
      sections: [
        {
          h: "Incolla nell’editor",
          p: "Basta anche solo un pezzo di file. Il linguaggio viene riconosciuto da solo.",
          bullets: [
            "Funziona con più di 20 linguaggi, tra cui JavaScript, TypeScript, Python, Java, Go, Rust, PHP e SQL",
            "Se hai un messaggio d’errore dal terminale, incollalo insieme al codice: l’errore viene collegato alle tue righe",
          ],
        },
        {
          h: "Trascina file, cartelle o uno ZIP",
          p: "Ogni file si apre come scheda nell’editor e il report li legge insieme. Quanti ne puoi caricare dipende dal piano.",
          bullets: [
            "Free: 1 file, fino a 10.000 caratteri",
            "Starter: 3 file, fino a 30.000 caratteri ciascuno",
            "Pro: 5 file, fino a 80.000 caratteri ciascuno, anche da uno ZIP",
          ],
        },
        {
          h: "Importa da GitHub",
          p: "Incolla l’indirizzo di un file su github.com o raw.githubusercontent.com. Un file per volta, da Starter in su.",
        },
      ],
      checklist: [
        "Il file è troppo lungo? Togli dati di esempio e codice generato, o dividilo",
        "Lo ZIP ha più di 5 file? Tieni quelli che c’entrano con il problema",
      ],
      resources: [
        { label: "Prova la demo", href: "/#demo" },
        { label: "Confronta i piani", href: "/pricing" },
      ],
      cta: "Apri la chat",
    },
    en: {
      step: 1,
      title: "Paste or upload your code",
      intro: "There are three ways to give Semplycode your code. The report is the same: pick whichever is easiest for you.",
      sections: [
        {
          h: "Paste into the editor",
          p: "Even part of a file is enough. The language is detected for you.",
          bullets: [
            "Works with 20+ languages, including JavaScript, TypeScript, Python, Java, Go, Rust, PHP and SQL",
            "Got an error message from the terminal? Paste it with the code and it is mapped to your lines",
          ],
        },
        {
          h: "Drop files, folders or a ZIP",
          p: "Each file opens as a tab in the editor and the report reads them together. How many you can upload depends on your plan.",
          bullets: [
            "Free: 1 file, up to 10,000 characters",
            "Starter: 3 files, up to 30,000 characters each",
            "Pro: 5 files, up to 80,000 characters each, also from a ZIP",
          ],
        },
        {
          h: "Import from GitHub",
          p: "Paste the address of a file on github.com or raw.githubusercontent.com. One file at a time, from Starter up.",
        },
      ],
      checklist: [
        "File too long? Remove sample data and generated code, or split it",
        "More than 5 files in the ZIP? Keep the ones related to the problem",
      ],
      resources: [
        { label: "Try the demo", href: "/#demo" },
        { label: "Compare plans", href: "/pricing" },
      ],
      cta: "Open the chat",
    },
  },
  "analysis": {
    it: {
      step: 2,
      title: "Leggi l’analisi",
      intro: "Ogni report ha la stessa struttura: gli errori con la riga, il perché, il codice corretto. Dopo il primo sai già dove guardare.",
      sections: [
        {
          h: "Correzione o Revisione",
          p: "Scegli la modalità prima di inviare: decide quanto Semplycode può cambiare il tuo codice.",
          bullets: [
            "Correzione sistema solo gli errori e lascia la struttura com’è",
            "Revisione guarda anche nomi, duplicazioni, leggibilità, prestazioni e sicurezza",
          ],
        },
        {
          h: "La riga dell’errore",
          p: "Sopra le 50 righe il report cita sempre il numero di riga. Clicca il numero e l’editor ti porta lì.",
          code: "## Errori trovati\n- Riga 3: il ciclo legge un elemento oltre la fine dell'array\n\n## Spiegazione\nGli indici vanno da 0 a length - 1. All'ultimo giro\ncarrello[i] è undefined e leggerne il prezzo dà errore.\n\n## Codice corretto\nfor (let i = 0; i < carrello.length; i++) {",
        },
        {
          h: "Continua a chiedere",
          p: "Non ti torna un passaggio? Chiedi il perché o una variante nella stessa chat: il codice è già lì.",
        },
      ],
      checklist: [
        "Hai modificato il file dopo l’analisi? I numeri di riga possono essere sfasati",
        "Hai incollato uno stack trace? Controlla che la riga evidenziata sia quella giusta",
      ],
      resources: [
        { label: "Come si legge il report", href: "/docs#report" },
        { label: "Prova la demo", href: "/#demo" },
      ],
      cta: "Analizza il tuo codice",
    },
    en: {
      step: 2,
      title: "Read the analysis",
      intro: "Every report has the same structure: the errors with their line, the reason, the corrected code. After the first one you know where to look.",
      sections: [
        {
          h: "Correction or Revision",
          p: "Pick the mode before you send: it decides how much Semplycode can change your code.",
          bullets: [
            "Correction fixes errors only and leaves the structure as it is",
            "Revision also checks naming, duplication, readability, performance and security",
          ],
        },
        {
          h: "The line with the error",
          p: "Above 50 lines the report always cites the line number. Click the number and the editor takes you there.",
          code: "## Errors found\n- Line 3: the loop reads one element past the end of the array\n\n## Explanation\nIndexes go from 0 to length - 1. On the last pass\ncart[i] is undefined and reading its price throws.\n\n## Corrected code\nfor (let i = 0; i < cart.length; i++) {",
        },
        {
          h: "Keep asking",
          p: "Something doesn’t add up? Ask why, or for a variant, in the same chat: the code is already there.",
        },
      ],
      checklist: [
        "Edited the file after the analysis? Line numbers may be off",
        "Pasted a stack trace? Check that the highlighted line is the right one",
      ],
      resources: [
        { label: "How to read the report", href: "/docs#report" },
        { label: "Try the demo", href: "/#demo" },
      ],
      cta: "Analyze your code",
    },
  },
  "apply-and-continue": {
    it: {
      step: 3,
      title: "Applica e continua",
      intro: "Porta la correzione nel file, tieni da parte la spiegazione e mandala a chi ti serve.",
      sections: [
        {
          h: "Copia o applica",
          p: "Copia mette il codice negli appunti. Applica ti mostra prima le differenze, riga per riga, e cambia il file solo se confermi.",
          bullets: [
            "Agisce sulla scheda aperta: se hai più file, seleziona prima quello giusto",
            "Rileggi il punto modificato prima di portarlo nel tuo progetto",
          ],
        },
        {
          h: "Salva nel cassetto",
          p: "La spiegazione resta con il suo codice, già divisa per categoria. Quando è ora di ripassarla, un mini-quiz controlla se la ricordi.",
          bullets: ["Se rispondi bene la nota torna più avanti, prima dopo 3 giorni e poi sempre più di rado", "Se sbagli torna domani"],
        },
        {
          h: "Esporta o condividi",
          p: "Scarica la chat in Markdown o solo il codice. Oppure crea un link che chiunque può aprire, anche senza account.",
          bullets: ["Il link nasce solo quando lo chiedi tu e dopo 7 giorni scade"],
        },
      ],
      checklist: [
        "Hai applicato la correzione? Rifai l’analisi per controllare",
        "Il link si apre senza accesso: controlla che nel codice non ci siano password o chiavi",
      ],
      resources: [
        { label: "Apri il cassetto", href: "/notes" },
        { label: "Come funziona il ripasso", href: "/docs#cassetto" },
      ],
      cta: "Torna alla chat",
    },
    en: {
      step: 3,
      title: "Apply and keep going",
      intro: "Bring the fix into your file, keep the explanation and send it to whoever needs it.",
      sections: [
        {
          h: "Copy or apply",
          p: "Copy puts the code on your clipboard. Apply first shows you the differences, line by line, and changes the file only if you confirm.",
          bullets: [
            "It acts on the open tab: with several files, select the right one first",
            "Read the changed part again before moving it into your project",
          ],
        },
        {
          h: "Save to the drawer",
          p: "The explanation stays with its code, already sorted by category. When it is time to review it, a mini-quiz checks whether you remember.",
          bullets: ["Get it right and the note comes back later, first after 3 days and then less and less often", "Get it wrong and it comes back tomorrow"],
        },
        {
          h: "Export or share",
          p: "Download the chat as Markdown or just the code. Or create a link anyone can open, even without an account.",
          bullets: ["The link is created only when you ask for it and expires after 7 days"],
        },
      ],
      checklist: [
        "Applied the fix? Run the analysis again to check",
        "The link opens without logging in: make sure the code has no passwords or keys",
      ],
      resources: [
        { label: "Open the drawer", href: "/notes" },
        { label: "How review works", href: "/docs#cassetto" },
      ],
      cta: "Back to the chat",
    },
  },
};

// Alias per retro-compatibilità: vecchi slug italiani → nuovi inglesi (route solo in inglese)
const alias: Record<string, string> = {
  "incolla-o-carica": "paste-or-upload",
  "analisi-in-italiano": "analysis",
  "applica-e-continua": "apply-and-continue",
};

export default function GuidePage() {
  const params = useParams<{ slug: string }>();
  const rawSlug = params?.slug as string;
  const slug = alias[rawSlug] || rawSlug;
  const { language } = useLanguage();
  const data = guides[slug];
  const guide = data ? (data[language as keyof typeof data] as Guide) || data.it : null;

  const en = language === "en";
  const link =
    "text-brand-ink underline decoration-brand-rule underline-offset-4 hover:decoration-current transition-colors";

  if (!guide) {
    return (
      <div className="flex min-h-screen flex-col bg-page font-sans text-ink">
        <Navbar />
        <main className="container mx-auto max-w-3xl grow pb-24 pt-28 sm:pt-32">
          <h1 className="mb-4 text-3xl font-semibold tracking-[-0.02em]">{en ? "Guide not found" : "Guida non trovata"}</h1>
          <Link href="/#come-funziona" className={link}>
            {en ? "See how it works" : "Vedi come funziona"}
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-page font-sans text-ink">
      <Navbar />
      <main className="container mx-auto max-w-3xl grow pb-24 pt-28 sm:pt-32">
        <div className="mb-12 flex items-start justify-between gap-8">
          <div>
            <p className="mb-3 text-sm text-muted">
              {en ? `Step ${guide.step} of 3` : `Passo ${guide.step} di 3`}
            </p>
            <h1 className="mb-4 text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">{guide.title}</h1>
            <p className="max-w-xl leading-relaxed text-ink-2 sm:text-lg">{guide.intro}</p>
          </div>
          <Scene3D {...STEPS_3D[guide.step - 1]} sizes="200px" className="hidden w-[200px] shrink-0 sm:block" replayOnHover />
        </div>

        {guide.sections.map((s) => (
          <section key={s.h} className="border-t border-rule py-8">
            <h2 className="mb-2 text-lg font-semibold">{s.h}</h2>
            <p className="leading-relaxed text-ink-2">{s.p}</p>
            {s.bullets && (
              <ul className="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-ink-2 marker:text-muted">
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            {s.code && (
              <pre className="mt-4 overflow-x-auto rounded-lg bg-[#0f172a] p-4 font-mono text-[13px] leading-[1.7] text-slate-200">
                <code>{s.code}</code>
              </pre>
            )}
          </section>
        ))}

        <section className="border-t border-rule py-8">
          <h2 className="mb-4 text-lg font-semibold">{en ? "Before you move on" : "Prima di andare avanti"}</h2>
          <ul className="list-disc space-y-2 pl-5 leading-relaxed text-ink-2 marker:text-muted">
            {guide.checklist.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
            {guide.resources.map((r) => (
              <Link key={r.label} href={r.href} className={link}>
                {r.label}
              </Link>
            ))}
          </p>
        </section>

        <div className="flex flex-col gap-3 xs:flex-row">
          <Link
            href="/chat"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-brand px-5 text-sm font-medium text-on-brand hover:opacity-90 transition-opacity"
          >
            {guide.cta}
          </Link>
          <Link
            href={guide.step < 3 ? `/guide/${SLUGS[guide.step]}` : "/#come-funziona"}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-rule-strong bg-surface px-5 text-sm font-medium text-ink hover:bg-raised transition-colors"
          >
            {guide.step < 3 ? (en ? "Next step" : "Passo successivo") : en ? "See all steps" : "Vedi tutti i passi"}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
