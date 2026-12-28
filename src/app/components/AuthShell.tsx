"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/context/LanguageContext";
import Scene3D from "./scene3d/Scene3D";
import braceLeft from "@/assets/3d/brace-left.webp";
import braceRight from "@/assets/3d/brace-right.webp";

/** Pezzi comuni di accesso, registrazione e recupero password. */

export const authLink =
  "font-medium text-brand-ink underline decoration-brand-rule underline-offset-4 hover:decoration-current transition-colors";

const COPY = {
  it: { show: "Mostra password", hide: "Nascondi password", or: "oppure", google: "Continua con Google", github: "Continua con GitHub" },
  en: { show: "Show password", hide: "Hide password", or: "or", google: "Continue with Google", github: "Continue with GitHub" },
};
const useCopy = () => COPY[useLanguage().language === "en" ? "en" : "it"];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-page font-sans text-ink">
      <header className="flex h-16 shrink-0 items-center border-b border-rule px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 rounded-lg">
          <img src="/semplycode.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="text-[17px] font-semibold tracking-tight">semplycode</span>
        </Link>
      </header>
      <main className="flex grow items-center justify-center overflow-hidden px-4 py-12">
        {/* Le graffe della home, attorno al modulo */}
        <div className="relative w-full max-w-sm">
          <div className="absolute right-full top-1/2 mr-16 hidden w-32 -translate-y-1/2 lg:block">
            <Scene3D name="brace-left" poster={braceLeft} />
          </div>
          <div className="absolute left-full top-1/2 ml-16 hidden w-32 -translate-y-1/2 lg:block">
            <Scene3D name="brace-right" poster={braceRight} />
          </div>
          <h1 className="mb-2 text-3xl font-semibold tracking-[-0.02em]">{title}</h1>
          <p className="mb-8 text-[15px] leading-relaxed text-ink-2">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

const input =
  "h-11 w-full rounded-lg border border-rule-strong bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm";

export function AuthField({ label, id, ...props }: ComponentProps<"input"> & { label: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <input id={id} name={id} className={input} {...props} />
    </div>
  );
}

export function AuthPassword({ label, id, ...props }: ComponentProps<"input"> & { label: string; id: string }) {
  const t = useCopy();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input id={id} name={id} className={`${input} pr-11`} {...props} type={visible ? "text" : "password"} />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? t.hide : t.show}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-muted hover:text-ink transition-colors"
        >
          {visible ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
        </button>
      </div>
    </div>
  );
}

export function AuthSubmit({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      aria-busy={loading}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-medium text-on-brand hover:opacity-90 disabled:opacity-60 transition-opacity"
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function AuthNotice({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`mb-6 flex gap-3 rounded-lg border p-3 text-sm leading-relaxed text-ink ${
        tone === "error" ? "border-red-500/30 bg-red-500/10" : "border-brand-rule bg-brand-wash"
      }`}
    >
      <Icon
        size={18}
        strokeWidth={1.5}
        className={`mt-0.5 shrink-0 ${tone === "error" ? "text-red-600 dark:text-red-400" : "text-brand-ink"}`}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const oauthButton =
  "flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-rule-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-raised transition-colors";

export function AuthProviders() {
  const t = useCopy();
  const signIn = (provider: "google" | "github") =>
    createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/api/auth/callback` },
    });

  return (
    <>
      <div className="my-6 flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-rule" />
        {t.or}
        <span className="h-px flex-1 bg-rule" />
      </div>
      <div className="space-y-3">
        <button type="button" onClick={() => signIn("google")} className={oauthButton}>
          <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 019.5 24c0-1.59.28-3.14.77-4.58l-7.98-6.19A23.99 23.99 0 000 24c0 5.13 1.62 9.87 4.38 13.69l6.15-5.1z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          {t.google}
        </button>
        <button type="button" onClick={() => signIn("github")} className={oauthButton}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
          </svg>
          {t.github}
        </button>
      </div>
    </>
  );
}
