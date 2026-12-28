"use client";

import React, { useState, Suspense, ChangeEvent, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthField, AuthNotice, AuthPassword, AuthProviders, AuthShell, AuthSubmit, authLink } from "@/app/components/AuthShell";
import { useLanguage } from "../../context/LanguageContext";

function LoginForm() {
  const { language } = useLanguage();
  const t = {
    it: {
      registeredSuccess: "Account creato. Ora puoi accedere.",
      invalidCredentials: "Email o password non corrette.",
      title: "Accedi",
      noAccount: "Non hai un account?",
      createFree: "Creane uno gratis",
      recoverPassword: "Recupera la password",
      emailLabel: "Email",
      emailPlaceholder: "nome@esempio.com",
      passwordLabel: "Password",
      forgotPassword: "Password dimenticata?",
      login: "Accedi",
    },
    en: {
      registeredSuccess: "Account created. You can now log in.",
      invalidCredentials: "Incorrect email or password.",
      title: "Log in",
      noAccount: "Don't have an account?",
      createFree: "Create one for free",
      recoverPassword: "Recover your password",
      emailLabel: "Email",
      emailPlaceholder: "name@example.com",
      passwordLabel: "Password",
      forgotPassword: "Forgot password?",
      login: "Log in",
    },
  }[language];
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const registered = Boolean(searchParams.get("registered"));

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });

      if (error) {
        throw new Error(t.invalidCredentials);
      }

      // Solo percorsi interni: un link di accesso non deve poter portare su un altro sito.
      const callbackUrl = searchParams.get("callbackUrl") ?? "";
      router.push(/^\/(?![/\\])/.test(callbackUrl) ? callbackUrl : "/chat");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title={t.title}
      subtitle={
        <>
          {t.noAccount}{" "}
          <Link href="/register" className={authLink}>
            {t.createFree}
          </Link>
        </>
      }
    >
      {error && (
        <AuthNotice tone="error">
          {error}{" "}
          <Link href="/forgot-password" className="font-medium underline underline-offset-4">
            {t.recoverPassword}
          </Link>
        </AuthNotice>
      )}
      {registered && !error && <AuthNotice tone="success">{t.registeredSuccess}</AuthNotice>}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <AuthField
          id="email"
          label={t.emailLabel}
          type="email"
          autoComplete="email"
          required
          value={formData.email}
          onChange={handleChange}
          placeholder={t.emailPlaceholder}
        />
        <AuthPassword
          id="password"
          label={t.passwordLabel}
          autoComplete="current-password"
          required
          value={formData.password}
          onChange={handleChange}
        />
        <p className="text-right text-sm">
          <Link href="/forgot-password" className={authLink}>
            {t.forgotPassword}
          </Link>
        </p>
        <AuthSubmit loading={isLoading}>{t.login}</AuthSubmit>
      </form>
      <AuthProviders />
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-page" />}>
      <LoginForm />
    </Suspense>
  );
}
