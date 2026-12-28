"use client";

import { useState, useEffect } from "react";
import { Copy, Check, RefreshCw, Loader2 } from "lucide-react";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { useLanguage } from "../../context/LanguageContext";

export default function ExtensionLinkPage() {
  const { language } = useLanguage();
  const t = {
    it: {
      title: "Collega l'estensione",
      subtitle: "Usa questo codice per accedere dall'estensione Chrome con lo stesso account.",
      generating: "Genero il codice",
      validNote: "Valido 2 minuti · uso singolo",
      copied: "Copiato",
      copy: "Copia codice",
      newCodeTitle: "Genera un nuovo codice",
      genError: "Non sono riuscito a generare il codice",
      copyError: "Impossibile copiare automaticamente: seleziona e copia il codice.",
      howTo: "Come collegare",
      step1: "Copia il codice qui sopra",
      step2a: "Nella schermata di accesso dell'estensione apri",
      step2b: "“Hai già fatto l'accesso nella webapp?”",
      step3a: "Incolla il codice in",
      step3b: "“Codice di collegamento”",
      step3c: "e premi",
      step3d: "Collega",
    },
    en: {
      title: "Link the extension",
      subtitle: "Use this code to sign in from the Chrome extension with the same account.",
      generating: "Generating the code",
      validNote: "Valid 2 minutes · single use",
      copied: "Copied",
      copy: "Copy code",
      newCodeTitle: "Generate a new code",
      genError: "Couldn't generate the code",
      copyError: "Could not copy automatically: select and copy the code.",
      howTo: "How to link",
      step1: "Copy the code above",
      step2a: "On the extension's sign-in screen, open",
      step2b: "“Already signed in to the web app?”",
      step3a: "Paste the code into",
      step3b: "“Link code”",
      step3c: "and press",
      step3d: "Link",
    },
  }[language];
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const generateCode = async () => {
    try {
      const res = await fetch("/api/auth/link-code/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.genError);
      setCode(data.code);
    } catch (err) {
      setError((err as Error).message || t.genError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void generateCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un codice all'apertura, non a ogni cambio di lingua
  }, []);

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t.copyError);
    }
  };

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-page flex items-center justify-center px-4 pb-24 pt-28">
        <div className="max-w-md w-full">
          <h1 className="mb-3 text-3xl font-semibold tracking-[-0.02em] text-ink">{t.title}</h1>
          <p className="mb-8 text-ink-2">{t.subtitle}</p>

          <div className="rounded-xl border border-rule bg-surface p-6">

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
                <Loader2 size={16} className="animate-spin" /> {t.generating}
              </div>
            ) : code ? (
              <>
                <div className="mb-4 text-center">
                  <div className="max-h-28 overflow-y-auto break-all px-4 font-mono text-lg text-ink bg-raised border border-rule rounded-lg py-4 select-all">
                    {code}
                  </div>
                  <p className="mt-2 text-sm text-muted">
                    {t.validNote}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-brand text-sm font-medium text-on-brand hover:opacity-90 transition-opacity"
                  >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? t.copied : t.copy}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setError("");
                      void generateCode();
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-rule-strong text-ink-2 hover:bg-raised hover:text-ink transition-colors"
                    title={t.newCodeTitle}
                    aria-label={t.newCodeTitle}
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>
              </>
            ) : (
              <p className="text-center text-sm text-red-600 dark:text-red-400 py-6">{error}</p>
            )}

            <div className="mt-6 pt-5 border-t border-rule">
              <p className="mb-2 text-sm font-medium text-ink">
                {t.howTo}
              </p>
              <ol className="text-sm text-ink-2 space-y-1.5 list-decimal pl-5">
                <li>{t.step1}</li>
                <li>
                  {t.step2a}{" "}
                  <strong className="font-medium text-ink">{t.step2b}</strong>
                </li>
                <li>
                  {t.step3a} <strong className="font-medium text-ink">{t.step3b}</strong> {t.step3c}{" "}
                  <strong className="font-medium text-ink">{t.step3d}</strong>
                </li>
              </ol>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
