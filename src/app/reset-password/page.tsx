'use client';

import React, { useState, Suspense, ChangeEvent, FormEvent } from 'react';
import Link from 'next/link';
import { AuthNotice, AuthPassword, AuthShell, AuthSubmit, authLink } from '@/app/components/AuthShell';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../context/LanguageContext';

function ResetPasswordForm() {
  const { language } = useLanguage();
  const t = {
    it: {
      newLink: 'Richiedi un nuovo link',
      done: 'Password aggiornata. Ti porto all’accesso…',
      mismatch: 'Le password non corrispondono',
      resetError: 'Errore durante il reset',
      title: 'Scegli una nuova password',
      subtitle: 'Dopo il salvataggio accedi con quella nuova.',
      newPassword: 'Nuova password',
      confirmPassword: 'Conferma password',
      minChars: 'Almeno 8 caratteri',
      submit: 'Salva password',
      remember: 'Ricordi la password?',
      login: 'Accedi',
    },
    en: {
      newLink: 'Request a new link',
      done: 'Password updated. Taking you to sign in…',
      mismatch: 'Passwords do not match',
      resetError: 'Error during reset',
      title: 'Choose a new password',
      subtitle: 'Once saved, log in with the new one.',
      newPassword: 'New password',
      confirmPassword: 'Confirm password',
      minChars: 'At least 8 characters',
      submit: 'Save password',
      remember: 'Remember your password?',
      login: 'Log in',
    },
  }[language];
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [linkExpired, setLinkExpired] = useState(false);
  const [formData, setFormData] = useState({
    password: '',
    confirmPassword: '',
  });

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      setError(t.mismatch);
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: formData.password,
          confirmPassword: formData.confirmPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.code === 'LINK_EXPIRED') setLinkExpired(true);
        throw new Error(data.error || t.resetError);
      }

      setSuccess(t.done);
      setFormData({ password: '', confirmPassword: '' });

      setTimeout(() => {
        router.push('/login?reset=success');
      }, 2000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell title={t.title} subtitle={t.subtitle}>
      {error && (
        <AuthNotice tone="error">
          {error}
          {linkExpired && (
            <>
              {' '}
              <Link href="/forgot-password" className="font-medium underline underline-offset-4">{t.newLink}</Link>
            </>
          )}
        </AuthNotice>
      )}
      {success && <AuthNotice tone="success">{success}</AuthNotice>}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <AuthPassword
          id="password"
          label={t.newPassword}
          autoComplete="new-password"
          required
          minLength={8}
          value={formData.password}
          onChange={handleChange}
          placeholder={t.minChars}
        />
        <AuthPassword
          id="confirmPassword"
          label={t.confirmPassword}
          autoComplete="new-password"
          required
          minLength={8}
          value={formData.confirmPassword}
          onChange={handleChange}
        />
        <AuthSubmit loading={isLoading}>{t.submit}</AuthSubmit>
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-page" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
