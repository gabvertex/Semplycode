'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import { useLanguage } from '../../../context/LanguageContext';

interface SharedPayload {
  title?: string;
  language?: string;
  analysis: string;
}

export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const { language } = useLanguage();
  const t = {
    it: {
      loadError: 'Impossibile caricare la condivisione',
      back: 'Vai a Semplycode',
      sharedTitle: 'Analisi condivisa',
      languageLabel: 'Linguaggio:',
    },
    en: {
      loadError: 'Could not load the shared analysis',
      back: 'Go to Semplycode',
      sharedTitle: 'Shared analysis',
      languageLabel: 'Language:',
    },
  }[language];
  const [data, setData] = useState<SharedPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/share/${token}`)
      .then((r) => r.json())
      .then((j: { error?: string; payload?: SharedPayload }) => {
        if (j.error) setError(j.error);
        else setData(j.payload!);
      })
      .catch(() => setError(t.loadError));
  }, [token, t.loadError]);

  return (
    <div className="min-h-screen bg-page text-ink">
      <Navbar />
      <main className="container mx-auto max-w-3xl pb-24 pt-28 sm:pt-32">
        <Link href="/" className="mb-6 inline-block text-sm text-brand-ink underline decoration-brand-rule underline-offset-4 hover:decoration-current">
          {t.back}
        </Link>
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        {data && (
          <article className="max-w-none">
            <h1 className="mb-2 text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
              {data.title || t.sharedTitle}
            </h1>
            {data.language && (
              <p className="mb-8 text-sm text-muted">{t.languageLabel} {data.language}</p>
            )}
            <div className="notes-markdown text-[15px] leading-relaxed text-ink-2">
              <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']}>{data.analysis}</ReactMarkdown>
            </div>
          </article>
        )}
      </main>
      <Footer />
    </div>
  );
}
