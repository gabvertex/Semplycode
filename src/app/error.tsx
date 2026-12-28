'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

const COPY = {
  it: {
    title: 'Qualcosa è andato storto',
    body: 'Si è verificato un errore imprevisto. Riprova o torna alla home.',
    retry: 'Riprova',
    home: 'Torna alla home',
    details: 'Dettagli errore (solo in sviluppo)',
  },
  en: {
    title: 'Something went wrong',
    body: 'An unexpected error occurred. Try again or go back to the home page.',
    retry: 'Try again',
    home: 'Back to home',
    details: 'Error details (development only)',
  },
};

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { language } = useLanguage();
  const t = COPY[language === 'en' ? 'en' : 'it'];

  useEffect(() => {
    // Log the error to an error reporting service (optional)
    console.error('Global error boundary caught:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-page flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <h1 className="mb-3 text-3xl font-semibold tracking-[-0.02em] text-ink">{t.title}</h1>

        <p className="mb-8 text-ink-2">
          {t.body}
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={reset}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-brand px-5 text-sm font-medium text-on-brand hover:opacity-90 transition-opacity"
          >
            {t.retry}
          </button>

          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-rule-strong bg-surface px-5 text-sm font-medium text-ink hover:bg-raised transition-colors"
          >
            {t.home}
          </Link>
        </div>

        {process.env.NODE_ENV === 'development' && (
          <details className="mt-8 text-left bg-raised border border-rule rounded-xl p-4 text-xs text-muted">
            <summary className="cursor-pointer font-medium text-ink-2 mb-2">{t.details}</summary>
            <pre className="whitespace-pre-wrap break-all">{error?.message}</pre>
            {error?.stack && (
              <pre className="mt-2 text-[11px] opacity-70 overflow-auto max-h-40">{error.stack}</pre>
            )}
          </details>
        )}
      </div>
    </div>
  );
}
