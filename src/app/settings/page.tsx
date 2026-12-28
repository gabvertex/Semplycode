"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSupabaseSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { User, Loader2, Save, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "../../context/LanguageContext";
import { supportTier } from "@/lib/support";
import { useTheme } from "@/context/ThemeContext";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import AgentCloudSettings from "@/app/components/AgentCloudSettings";
import { SkeletonSettings } from "@/app/components/Skeleton";

interface UserInfo {
  firstName: string;
  lastName: string;
  email: string;
  plan: string;
  avatarUrl?: string;
}

interface FeedbackInfo {
  type: "success" | "error";
  message: string;
}

const section = "border-t border-rule py-8";
const h2 = "mb-4 text-lg font-semibold text-ink";
const field =
  "w-full rounded-lg border border-rule-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm";
const label = "mb-1.5 block text-sm font-medium text-ink";
const secondary =
  "inline-flex h-11 items-center justify-center rounded-lg border border-rule-strong bg-surface px-5 text-sm font-medium text-ink hover:bg-raised transition-colors";

const PLAN_NAME: Record<string, string> = { free: "Free", starter: "Starter", pro: "Pro", enterprise: "Team" };

export default function SettingsPage() {
  const router = useRouter();
  const { user: supabaseUser, status } = useSupabaseSession();
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [feedback, setFeedback] = useState<FeedbackInfo | null>(null);
  const { language, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const t = {
    it: {
      personalInfo: "Informazioni personali",
      firstName: "Nome",
      lastName: "Cognome",
      emailLocked: "L'email non si può cambiare.",
      subscription: "Abbonamento",
      support: { priority: "Supporto prioritario incluso.", email: "Supporto via email incluso.", standard: "Hai un problema o una domanda?" },
      supportCta: "Contatta il supporto",
      tokensFree: "30 crediti al mese, circa 6 analisi",
      tokensStarter: "1.500 crediti al mese, circa 300 analisi",
      tokensPro: "3.000 crediti al mese, circa 600 analisi",
      tokensEnterprise: "Crediti su richiesta",
      language: "Lingua",
      title: "Impostazioni",
      seePlans: "Vedi i piani",
      manage: "Gestisci o disdici",
      manageHint: "Su Stripe puoi disdire, cambiare carta e scaricare le fatture.",
      manageFailed: "Non riusciamo ad aprire la gestione dell'abbonamento. Riprova tra poco.",
      appearance: "Lingua e tema",
      darkTheme: "Tema scuro",
      exportTitle: "Esportazione",
      exportDesc: "Vale per il codice e le chat che scarichi da questo browser.",
      exportPathLabel: "Cartella preferita",
      exportPathPh: "es. C:/Progetti/Semplycode oppure Semplycode/Exports",
      exportHint: "Dove finiscono i file lo decide il browser: per cambiarlo, imposta la cartella dei download nelle sue impostazioni.",
      prefixLabel: "Metti il nome della cartella davanti ai file",
      prefixExA: "Per esempio",
      savedOk: "Modifiche salvate.",
      saveFailed: "Salvataggio non riuscito",
      noChanges: "Nessuna modifica da salvare",
      saveChangesTitle: "Salva le modifiche",
      saving: "Salvataggio",
      save: "Salva modifiche",
      logout: "Esci dall'account",
    },
    en: {
      personalInfo: "Personal info",
      firstName: "First name",
      lastName: "Last name",
      emailLocked: "Email cannot be changed.",
      subscription: "Subscription",
      support: { priority: "Priority support included.", email: "Email support included.", standard: "Have a problem or a question?" },
      supportCta: "Contact support",
      tokensFree: "30 credits a month, about 6 analyses",
      tokensStarter: "1,500 credits a month, about 300 analyses",
      tokensPro: "3,000 credits a month, about 600 analyses",
      tokensEnterprise: "Credits on request",
      language: "Language",
      title: "Settings",
      seePlans: "See plans",
      manage: "Manage or cancel",
      manageHint: "On Stripe you can cancel, change card and download invoices.",
      manageFailed: "We can't open subscription management. Try again shortly.",
      appearance: "Language and theme",
      darkTheme: "Dark theme",
      exportTitle: "Export",
      exportDesc: "Applies to the code and chats you download from this browser.",
      exportPathLabel: "Preferred folder",
      exportPathPh: "e.g. C:/Projects/Semplycode or Semplycode/Exports",
      exportHint: "The browser decides where files are saved: to change it, set the download folder in its settings.",
      prefixLabel: "Add the folder name to file names",
      prefixExA: "For example",
      savedOk: "Changes saved.",
      saveFailed: "Save failed",
      noChanges: "No changes to save",
      saveChangesTitle: "Save changes",
      saving: "Saving",
      save: "Save changes",
      logout: "Log out",
    },
  }[language];

  useEffect(() => {
    if (status === "loading") return;
    if (supabaseUser) {
      const fullName = supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || "";
      const firstName = fullName.split(" ")[0] || "User";
      const lastName = fullName.split(" ").slice(1).join(" ") || "";
      setUser({
        firstName,
        lastName,
        email:     supabaseUser.email || "",
        plan:      "free",
        avatarUrl: supabaseUser.user_metadata?.avatar_url || supabaseUser.user_metadata?.picture,
      });
      setSavedName({ firstName, lastName });
      fetch("/api/usage/stats")
        .then((r) => r.ok ? r.json() : null)
        .then((data) => {
          if (data?.plan) setUser((prev) => prev ? { ...prev, plan: data.plan } : prev);
        })
        .catch(() => {});
    } else {
      router.push("/login");
    }
  }, [supabaseUser, status, router]);

  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState("");
  // Team si attiva a mano, senza abbonamento Stripe.
  const hasSubscription = user?.plan === "starter" || user?.plan === "pro";

  const openPortal = async () => {
    setPortalLoading(true);
    setPortalError("");
    try {
      const response = await fetch("/api/billing/portal", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setPortalError(data.error || t.manageFailed);
    } catch {
      setPortalError(t.manageFailed);
    }
    setPortalLoading(false);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  const [exportPath, setExportPath] = useState("");
  const [exportAutoPrefix, setExportAutoPrefix] = useState(false);
  // Snapshot dei valori salvati: il bottone "Salva" si attiva solo se qualcosa cambia.
  const [savedName, setSavedName] = useState<{ firstName: string; lastName: string } | null>(null);
  const [savedExport, setSavedExport] = useState<{ path: string; prefix: boolean } | null>(null);

  useEffect(() => {
    try {
      const savedPath = localStorage.getItem("semplycode:export_path") || "";
      const savedPrefix = localStorage.getItem("semplycode:export_autoprefix") === "true";
      setExportPath(savedPath);
      setExportAutoPrefix(savedPrefix);
      setSavedExport({ path: savedPath, prefix: savedPrefix });
    } catch {
      // ignore
    }
  }, []);

  const handleSave = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      // Salva preferenze locali di esportazione
      try {
        localStorage.setItem("semplycode:export_path", exportPath.trim());
        localStorage.setItem("semplycode:export_autoprefix", exportAutoPrefix ? "true" : "false");
      } catch (err) {
        console.error("Failed to save export settings to localStorage:", err);
      }

      const response = await fetch("/api/user/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: user!.firstName, lastName: user!.lastName }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t.saveFailed);
      setUser((cur) => ({ ...cur!, ...data.user }));
      // Allinea gli snapshot ai valori appena salvati: il bottone torna disattivato.
      setSavedName({ firstName: user!.firstName, lastName: user!.lastName });
      setSavedExport({ path: exportPath.trim(), prefix: exportAutoPrefix });
      setFeedback({ type: "success", message: t.savedOk });
    } catch (error) {
      setFeedback({ type: "error", message: (error as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const initials = user
    ? `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase()
    : "?";

  const tokenLabel = {
    free: t.tokensFree,
    starter: t.tokensStarter,
    pro: t.tokensPro,
    enterprise: t.tokensEnterprise,
  }[user?.plan ?? "free"] ?? t.tokensFree;

  const isDirty =
    !!user &&
    !!savedName &&
    !!savedExport &&
    (user.firstName !== savedName.firstName ||
      user.lastName !== savedName.lastName ||
      exportPath.trim() !== savedExport.path ||
      exportAutoPrefix !== savedExport.prefix);

  if (!user || status === "loading") {
    return (
      <>
        <Navbar />
        <SkeletonSettings />
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />

      <main className="container mx-auto max-w-3xl pb-24 pt-28 sm:pt-32">
        <h1 className="mb-8 text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">{t.title}</h1>

        <div className="mb-8 flex items-center gap-4">
          {user.avatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={user.avatarUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-rule bg-raised text-lg font-medium text-ink-2">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
        </div>

        <section className={section}>
          <h2 className={h2}>{t.personalInfo}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="first-name" className={label}>{t.firstName}</label>
              <input
                id="first-name"
                type="text"
                autoComplete="given-name"
                value={user.firstName}
                onChange={(e) => setUser({ ...user, firstName: e.target.value })}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="last-name" className={label}>{t.lastName}</label>
              <input
                id="last-name"
                type="text"
                autoComplete="family-name"
                value={user.lastName}
                onChange={(e) => setUser({ ...user, lastName: e.target.value })}
                className={field}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="email" className={label}>Email</label>
              <input id="email" type="email" value={user.email} disabled className={`${field} cursor-not-allowed bg-raised text-muted`} />
              <p className="mt-1.5 text-sm text-muted">{t.emailLocked}</p>
            </div>
          </div>
        </section>

        <section className={section}>
          <h2 className={h2}>{t.subscription}</h2>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium text-ink">{PLAN_NAME[user.plan] ?? PLAN_NAME.free}</p>
              <p className="text-sm text-ink-2">{tokenLabel}</p>
            </div>
            {user.plan === "free" && (
              <Link href="/pricing" className={secondary}>
                {t.seePlans}
              </Link>
            )}
            {hasSubscription && (
              <button type="button" onClick={openPortal} disabled={portalLoading} className={`${secondary} gap-2 disabled:opacity-60`}>
                {portalLoading && <Loader2 size={16} className="animate-spin" />}
                {t.manage}
              </button>
            )}
          </div>
          {portalError && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{portalError}</p>}
          {hasSubscription && <p className="mt-4 text-sm text-ink-2">{t.manageHint}</p>}
          <p className="mt-4 text-sm text-ink-2">
            {t.support[supportTier(user.plan)]}{" "}
            <Link
              href="/feedback?topic=support"
              className="text-brand-ink underline decoration-brand-rule underline-offset-4 hover:decoration-current transition-colors"
            >
              {t.supportCta}
            </Link>
          </p>
        </section>

        <AgentCloudSettings />

        <section className={section}>
          <h2 className={h2}>{t.appearance}</h2>
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="language" className={label}>{t.language}</label>
              <div className="relative">
                <select
                  id="language"
                  value={language}
                  onChange={(e) => toggleLanguage(e.target.value as "it" | "en")}
                  className={`${field} cursor-pointer appearance-none pr-10`}
                >
                  <option value="it">Italiano</option>
                  <option value="en">English</option>
                </select>
                <ChevronDown size={16} strokeWidth={1.5} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
              </div>
            </div>
            <div className="flex h-11 items-center justify-between gap-4">
              <span id="dark-theme" className="text-sm font-medium text-ink">{t.darkTheme}</span>
              <button
                type="button"
                role="switch"
                aria-checked={theme === "dark"}
                aria-labelledby="dark-theme"
                onClick={toggleTheme}
                className={`h-7 w-12 rounded-full p-1 transition-colors ${theme === "dark" ? "bg-brand" : "bg-rule-strong"}`}
              >
                <span className={`block h-5 w-5 rounded-full bg-surface transition-transform ${theme === "dark" ? "translate-x-5" : ""}`} />
              </button>
            </div>
          </div>
        </section>

        <section className={section}>
          <h2 className={`${h2} !mb-1`}>{t.exportTitle}</h2>
          <p className="mb-4 text-sm text-ink-2">{t.exportDesc}</p>
          <label htmlFor="export-path-input" className={label}>{t.exportPathLabel}</label>
          <input
            id="export-path-input"
            type="text"
            value={exportPath}
            onChange={(e) => setExportPath(e.target.value)}
            placeholder={t.exportPathPh}
            className={`${field} font-mono`}
          />
          <p className="mt-1.5 text-sm text-muted">{t.exportHint}</p>
          <label className="mt-4 flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={exportAutoPrefix}
              onChange={(e) => setExportAutoPrefix(e.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-brand"
            />
            <span className="text-sm">
              <span className="block font-medium text-ink">{t.prefixLabel}</span>
              <span className="text-muted">
                {t.prefixExA} <code className="font-mono text-ink-2">Exports_solution.py</code>
              </span>
            </span>
          </label>
        </section>

        <div className={section}>
          {feedback && (
            <p
              role={feedback.type === "error" ? "alert" : "status"}
              className={`mb-4 text-sm ${feedback.type === "success" ? "text-brand-ink" : "text-red-600 dark:text-red-400"}`}
            >
              {feedback.message}
            </p>
          )}
          <div className="flex flex-col justify-between gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleSave}
              disabled={loading || !isDirty}
              title={!isDirty ? t.noChanges : t.saveChangesTitle}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-medium text-on-brand hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 transition-opacity"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? t.saving : t.save}
            </button>
            <button type="button" onClick={handleLogout} className={secondary}>
              {t.logout}
            </button>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
