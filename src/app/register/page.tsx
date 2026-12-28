'use client';

import React, { useState, ChangeEvent, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { AuthField, AuthNotice, AuthPassword, AuthProviders, AuthShell, AuthSubmit, authLink } from '@/app/components/AuthShell';
import { useLanguage } from '../../context/LanguageContext';

function getPasswordStrength(password: string, language: 'it' | 'en'): { label: string; color: string; steps: number } {
  if (!password) return { label: '', color: '', steps: 0 };
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const labels = language === 'en'
    ? ['Weak', 'Average', 'Good', 'Strong', 'Very strong']
    : ['Debole', 'Media', 'Buona', 'Forte', 'Molto forte'];
  const colors = ['bg-red-500', 'bg-amber-500', 'bg-amber-500', 'bg-brand', 'bg-brand'];
  const idx = Math.min(score, 4);
  return { label: labels[idx], color: colors[idx], steps: idx + 1 };
}

export default function RegisterPage() {
  const { language } = useLanguage();
  const t = {
    it: {
      registerFailed: 'Registrazione fallita',
      title: 'Crea il tuo account',
      hasAccount: "Hai già un account?",
      loginHere: 'Accedi',
      doneTitle: 'Controlla la tua email',
      doneBodyA: "Abbiamo inviato un link di conferma a",
      doneBodyB: "Aprilo per attivare l'account.",
      noMail: 'Non hai ricevuto nulla? Controlla la cartella spam.',
      firstName: 'Nome',
      lastName: 'Cognome',
      email: 'Email',
      emailPlaceholder: 'nome@esempio.com',
      password: 'Password',
      minChars: 'Almeno 8 caratteri',
      termsA: 'Creando un account, accetti i',
      termsB: 'Termini di servizio',
      termsC: 'e la',
      termsD: 'Privacy policy',
      createAccount: 'Crea account',
    },
    en: {
      registerFailed: 'Registration failed',
      title: 'Create your account',
      hasAccount: 'Already have an account?',
      loginHere: 'Log in',
      doneTitle: 'Check your email',
      doneBodyA: 'We sent a confirmation link to',
      doneBodyB: 'Open it to activate your account.',
      noMail: "Didn't receive anything? Check your spam folder.",
      firstName: 'First name',
      lastName: 'Last name',
      email: 'Email',
      emailPlaceholder: 'name@example.com',
      password: 'Password',
      minChars: 'At least 8 characters',
      termsA: 'By creating an account, you accept our',
      termsB: 'Terms of service',
      termsC: 'and',
      termsD: 'Privacy policy',
      createAccount: 'Create account',
    },
  }[language];
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: ''
  });

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

      try {
        const response = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData)
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || t.registerFailed);
        }

        if (data.needsEmailConfirmation) {
          setNeedsVerification(true);
          return;
        }

        const supabase = createClient();
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });

        if (!signInError) {
          router.push('/chat');
        } else {
          router.push('/login?registered=true');
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setIsLoading(false);
      }
  };

  const strength = getPasswordStrength(formData.password, language);

  if (needsVerification) {
    return (
      <AuthShell
        title={t.doneTitle}
        subtitle={
          <>
            {t.doneBodyA} <span className="font-medium text-ink">{formData.email}</span>. {t.doneBodyB}
          </>
        }
      >
        <p className="text-sm text-muted">{t.noMail}</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t.title}
      subtitle={
        <>
          {t.hasAccount}{' '}
          <Link href="/login" className={authLink}>
            {t.loginHere}
          </Link>
        </>
      }
    >
      {error && <AuthNotice tone="error">{error}</AuthNotice>}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-3">
          <AuthField id="firstName" label={t.firstName} type="text" autoComplete="given-name" required value={formData.firstName} onChange={handleChange} />
          <AuthField id="lastName" label={t.lastName} type="text" autoComplete="family-name" required value={formData.lastName} onChange={handleChange} />
        </div>
        <AuthField
          id="email"
          label={t.email}
          type="email"
          autoComplete="email"
          required
          value={formData.email}
          onChange={handleChange}
          placeholder={t.emailPlaceholder}
        />
        <div>
          <AuthPassword
            id="password"
            label={t.password}
            autoComplete="new-password"
            required
            minLength={8}
            value={formData.password}
            onChange={handleChange}
            placeholder={t.minChars}
          />
          {formData.password && (
            <div className="mt-2 flex items-center gap-3" aria-live="polite">
              <span className="flex flex-1 gap-1" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={`h-1 flex-1 rounded-full transition-colors ${n <= strength.steps ? strength.color : 'bg-rule-strong'}`} />
                ))}
              </span>
              <span className="text-xs text-ink-2">{strength.label}</span>
            </div>
          )}
        </div>
        <AuthSubmit loading={isLoading}>{t.createAccount}</AuthSubmit>
        <p className="text-sm leading-relaxed text-muted">
          {t.termsA}{' '}
          <Link href="/terms" className={authLink}>{t.termsB}</Link> {t.termsC}{' '}
          <Link href="/privacy" className={authLink}>{t.termsD}</Link>.
        </p>
      </form>
      <AuthProviders />
    </AuthShell>
  );
}
