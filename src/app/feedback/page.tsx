'use client';

import React, { useEffect, useState, ChangeEvent, FormEvent } from 'react';
import Link from 'next/link';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import { useLanguage } from '../../context/LanguageContext';
import { useSupabaseSession } from '@/lib/auth';
import { supportTier, type SupportTier } from '@/lib/support';

interface FormData {
  name: string;
  email: string;
  category: string;
  message: string;
}

interface Category {
  value: string;
  label: string;
}

export default function FeedbackPage() {
  const { language } = useLanguage();
  const t = {
    it: {
      thanks: 'Messaggio ricevuto',
      almostDone: 'Manca un passaggio',
      thanksBody: "Ti rispondiamo all'email che ci hai indicato.",
      thanksMailto: "Il messaggio è pronto nel tuo programma di posta: invialo da lì per farcelo arrivare.",
      backHome: 'Torna alla home',
      title: 'Scrivici',
      subtitle: 'Segnala un bug, proponi un\'idea o chiedi aiuto con il tuo account.',
      name: 'Nome',
      namePh: 'Il tuo nome',
      emailPh: 'tua@email.com',
      category: 'Categoria',
      message: 'Il tuo messaggio',
      messagePh: 'Cosa è successo, o cosa ti servirebbe?',
      sending: 'Invio in corso',
      send: 'Invia',
      footnote: "Cliccando “Invia” il messaggio viene spedito direttamente al team Semplycode.",
      categories: ['Feedback generale', 'Segnalazione bug', 'Richiesta funzionalità', 'Richiesta supporto', 'Altro'] as string[],
      accountEmail: "Email dell'account",
      tierNote: {
        priority: (e: string) => `Hai il piano Pro: la richiesta arriva come prioritaria e la leggiamo per prima. Ti rispondiamo a ${e}.`,
        email: (e: string) => `Con Starter hai il supporto via email: ti rispondiamo a ${e}.`,
        standard: () => "Ti rispondiamo appena possibile all'email indicata. Starter e Pro includono il supporto via email, Pro anche la priorità.",
      } as Record<SupportTier, (e: string) => string>,
    },
    en: {
      thanks: 'Message received',
      almostDone: 'One step left',
      thanksBody: "We'll reply to the email address you gave us.",
      thanksMailto: 'Your message is ready in your email app: send it from there so it reaches us.',
      backHome: 'Back to home',
      title: 'Write to us',
      subtitle: 'Report a bug, suggest an idea or get help with your account.',
      name: 'Name',
      namePh: 'Your name',
      emailPh: 'you@email.com',
      category: 'Category',
      message: 'Your message',
      messagePh: 'What happened, or what do you need?',
      sending: 'Sending',
      send: 'Send',
      footnote: 'Clicking "Send" delivers the message directly to the Semplycode team.',
      categories: ['General feedback', 'Bug report', 'Feature request', 'Support request', 'Other'] as string[],
      accountEmail: 'Account email',
      tierNote: {
        priority: (e: string) => `You're on Pro: your request is marked as priority and read first. We'll reply to ${e}.`,
        email: (e: string) => `Starter includes email support: we'll reply to ${e}.`,
        standard: () => "We'll reply as soon as we can to the email you give us. Starter and Pro include email support; Pro also gets priority.",
      } as Record<SupportTier, (e: string) => string>,
    },
  }[language];
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    category: 'general',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viaMailto, setViaMailto] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const { user } = useSupabaseSession();
  const accountEmail = user?.email ?? null;
  const [tier, setTier] = useState<SupportTier>('standard');

  // /feedback?topic=support apre il modulo già su "Richiesta supporto".
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('topic') === 'support') {
      setFormData((prev) => ({ ...prev, category: 'support' }));
    }
  }, []);

  // Utente loggato: email dell'account e livello di supporto del suo piano.
  useEffect(() => {
    if (!accountEmail) return;
    setFormData((prev) => ({ ...prev, email: accountEmail }));
    fetch('/api/usage/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { plan?: string } | null) => setTier(supportTier(d?.plan)))
      .catch(() => {});
  }, [accountEmail]);

  const categories: Category[] = [
    { value: 'general', label: t.categories[0] },
    { value: 'bug', label: t.categories[1] },
    { value: 'feature', label: t.categories[2] },
    { value: 'support', label: t.categories[3] },
    { value: 'other', label: t.categories[4] },
  ];

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const openMailtoFallback = () => {
    const subject = encodeURIComponent(`[Semplycode] Feedback - ${formData.category}`);
    const body = encodeURIComponent(
      `Nome: ${formData.name}\n` +
      `Email: ${formData.email}\n` +
      `Categoria: ${formData.category}\n\n` +
      `Messaggio:\n${formData.message}`
    );
    window.location.href = `mailto:gabriele.forestieri0912@gmail.com?subject=${subject}&body=${body}`;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSendError(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          category: formData.category,
          message: formData.message,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        mail?: { action: string; fields: Record<string, string> };
      };
      if (res.ok && data.mail) {
        const sent = await fetch(data.mail.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data.mail.fields),
          keepalive: true, // può impiegare un minuto: prosegue anche se si cambia pagina
        });
        // FormSubmit risponde 200 anche quando rifiuta: l'esito è in `success`, come stringa.
        const outcome = (await sent.json()) as { success?: string | boolean; message?: string };
        if (String(outcome.success) !== 'true') throw new Error(outcome.message);
        setViaMailto(false);
        setSubmitted(true);
      } else if (res.status === 429) {
        setSendError(data.error || (language === 'en' ? 'Too many attempts. Try again later.' : 'Troppi tentativi. Riprova più tardi.'));
      } else {
        // Servizio email non disponibile: ripiega sul client email.
        openMailtoFallback();
        setViaMailto(true);
        setSubmitted(true);
      }
    } catch (err) {
      console.error('Invio con FormSubmit non riuscito:', err);
      openMailtoFallback();
      setViaMailto(true);
      setSubmitted(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen flex-col bg-page font-sans text-ink">
        <Navbar />
        <main className="flex grow items-center justify-center px-4 pb-16 pt-28">
          <div className="max-w-md text-center">
            <h1 className="mb-3 text-3xl font-semibold tracking-[-0.02em]">{viaMailto ? t.almostDone : t.thanks}</h1>
            <p className="mb-8 text-ink-2">{viaMailto ? t.thanksMailto : t.thanksBody}</p>
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-rule-strong bg-surface px-5 text-sm font-medium text-ink hover:bg-raised transition-colors"
            >
              {t.backHome}
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-page font-sans text-ink">
      <Navbar />
      <main className="container mx-auto max-w-2xl grow pb-24 pt-28 sm:pt-32">
        <h1 className="mb-3 text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">{t.title}</h1>
        <p className="mb-10 leading-relaxed text-ink-2 sm:text-lg">{t.subtitle}</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="fb-name" className="mb-1.5 block text-sm font-medium text-ink">{t.name}</label>
              <input
                type="text"
                id="fb-name"
              name="name"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-rule-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm"
                placeholder={t.namePh}
              />
            </div>

            <div>
              <label htmlFor="fb-email" className="mb-1.5 block text-sm font-medium text-ink">{accountEmail ? t.accountEmail : 'Email'}</label>
              <input
                type="email"
                id="fb-email"
              name="email"
                value={formData.email}
                onChange={handleChange}
                readOnly={!!accountEmail}
                required
                className="w-full rounded-lg border border-rule-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm"
                placeholder={t.emailPh}
              />
            </div>
          </div>

          <div>
            <label htmlFor="fb-category" className="mb-1.5 block text-sm font-medium text-ink">{t.category}</label>
            <select
              id="fb-category"
              name="category"
              value={formData.category}
              onChange={handleChange}
              className="w-full rounded-lg border border-rule-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm"
            >
              {categories.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fb-message" className="mb-1.5 block text-sm font-medium text-ink">{t.message}</label>
            <textarea
              id="fb-message"
              name="message"
              value={formData.message}
              onChange={handleChange}
              required
              rows={6}
              className="w-full rounded-lg border border-rule-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm resize-y"
              placeholder={t.messagePh}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-brand px-5 text-sm font-medium text-on-brand hover:opacity-90 disabled:opacity-60 transition-opacity xs:w-auto"
          >
            {isSubmitting ? t.sending : t.send}
          </button>

          {sendError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {sendError}
            </p>
          )}

          <p className="text-sm text-ink-2">
            {t.tierNote[tier](accountEmail || formData.email)}
          </p>
          <p className="text-sm text-muted">
            {t.footnote}
          </p>
        </form>
      </main>
      <Footer />
    </div>
  );
}
