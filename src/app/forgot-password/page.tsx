'use client';

import React, { useState, FormEvent } from 'react';
import Link from 'next/link';
import { AuthField, AuthNotice, AuthShell, AuthSubmit, authLink } from '@/app/components/AuthShell';
import { useLanguage } from '../../context/LanguageContext';

export default function ForgotPasswordPage() {
  const { language } = useLanguage();
  const t = {
    it: {
      sendError: "Errore durante l'invio",
      title: 'Recupera la password',
      subtitle: 'Scrivi la tua email: ti mandiamo un link per sceglierne una nuova.',
      emailLabel: 'Email',
      send: 'Invia il link',
      remember: 'Ricordi la password?',
      login: 'Accedi',
    },
    en: {
      sendError: 'Error sending the email',
      title: 'Recover your password',
      subtitle: "Enter your email and we'll send you a link to choose a new one.",
      emailLabel: 'Email',
      send: 'Send the link',
      remember: 'Remember your password?',
      login: 'Log in',
    },
  }[language];
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [email, setEmail] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t.sendError);
      }

      setSuccess(data.message);
      setEmail('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell title={t.title} subtitle={t.subtitle}>
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      {success && <AuthNotice tone="success">{success}</AuthNotice>}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <AuthField
          id="email"
          label={t.emailLabel}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={language === 'en' ? 'name@example.com' : 'nome@esempio.com'}
        />
        <AuthSubmit loading={isLoading}>{t.send}</AuthSubmit>
      </form>

      <p className="mt-6 text-sm text-ink-2">
        {t.remember}{' '}
        <Link href="/login" className={authLink}>
          {t.login}
        </Link>
      </p>
    </AuthShell>
  );
}
