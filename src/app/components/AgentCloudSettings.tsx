"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2 } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

type Status = { connected: boolean; email: string | null };
type Notice = { ok: boolean; text: string };

const STRINGS = {
  it: {
    title: "AgentCloud",
    body: "Passa un'analisi della chat a un agente, per esempio per scriverne la documentazione o un post tecnico. Inviamo ad AgentCloud solo il testo che scegli. Ogni servizio usa i propri crediti.",
    linkedAs: (email: string | null) => (email ? `Collegato come ${email}` : "Collegato"),
    notLinked: "Non collegato",
    link: "Collega AgentCloud",
    unlink: "Scollega",
    failed: "AgentCloud non è disponibile. Riprova.",
    removed: "Collegamento rimosso.",
    removedHere:
      "Rimosso da Semplycode, ma AgentCloud non ha risposto: elimina lì la chiave “Semplycode” dalle chiavi API del tuo account.",
    results: {
      connected: "AgentCloud collegato. In chat trovi “Passa a un agente” sotto ogni risposta.",
      denied: "Collegamento annullato: non hai dato il consenso su AgentCloud.",
      expired: "Il collegamento è scaduto. Riprova da questa pagina.",
      error: "AgentCloud non ha completato il collegamento. Riprova tra qualche minuto.",
    } as Record<string, string>,
  },
  en: {
    title: "AgentCloud",
    body: "Hand a chat analysis to an agent, for example to turn it into documentation or a technical post. We only send AgentCloud the text you choose. Each service uses its own credits.",
    linkedAs: (email: string | null) => (email ? `Linked as ${email}` : "Linked"),
    notLinked: "Not linked",
    link: "Link AgentCloud",
    unlink: "Unlink",
    failed: "AgentCloud isn't available. Try again.",
    removed: "Link removed.",
    removedHere:
      "Removed from Semplycode, but AgentCloud didn't answer: delete the “Semplycode” key there, in your account's API keys.",
    results: {
      connected: "AgentCloud linked. In the chat you'll find “Hand to an agent” under every answer.",
      denied: "Linking cancelled: you didn't give consent on AgentCloud.",
      expired: "The link request expired. Try again from this page.",
      error: "AgentCloud didn't complete the link. Try again in a few minutes.",
    } as Record<string, string>,
  },
};

async function request(path: string, method: string) {
  const res = await fetch(`/api/agentcloud${path}`, { method });
  if (!res.ok) throw new Error();
  return res.json();
}

/** Impostazioni → AgentCloud. */
export default function AgentCloudSettings() {
  const { language } = useLanguage();
  const t = STRINGS[language];
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  // Esito del ritorno da AgentCloud (`/settings?agentcloud=…`), tradotto al render.
  const [result, setResult] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const outcome = new URLSearchParams(window.location.search).get("agentcloud");
    if (outcome) window.history.replaceState(null, "", "/settings#agentcloud");
    request("", "GET")
      .then((data: Status) => setStatus(data))
      .catch(() => setStatus({ connected: false, email: null }))
      .finally(() => {
        if (outcome) setResult(outcome);
      });
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setResult(null);
    setNotice(null);
    try {
      await action();
    } catch {
      setNotice({ ok: false, text: t.failed });
    }
    setBusy(false);
  };

  const connect = () =>
    run(async () => {
      window.location.href = (await request("/connect", "POST")).url;
    });

  const disconnect = () =>
    run(async () => {
      const { revoked } = await request("", "DELETE");
      setStatus({ connected: false, email: null });
      setNotice({ ok: revoked, text: revoked ? t.removed : t.removedHere });
    });

  const message = notice ?? (result && { ok: result === "connected", text: t.results[result] ?? t.results.error });

  return (
    <section id="agentcloud" className="scroll-mt-24 bg-white border border-[#e2e8f0] rounded-2xl p-6 shadow-sm">
      <h2 className="text-sm font-semibold text-[#0f172a] mb-2 flex items-center gap-2">
        <Bot className="w-4 h-4 text-emerald-500" /> {t.title}
      </h2>
      <p className="text-xs text-[#64748b] leading-relaxed">{t.body}</p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-4">
        <p className="min-w-0 break-words text-sm text-[#0f172a]">
          {status ? (status.connected ? t.linkedAs(status.email) : t.notLinked) : "…"}
        </p>
        <button
          type="button"
          onClick={status?.connected ? disconnect : connect}
          disabled={busy || !status}
          className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
            status?.connected
              ? "border border-[#e2e8f0] text-[#475569] hover:text-[#0f172a]"
              : "bg-emerald-700 text-white hover:bg-emerald-600"
          }`}
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {status?.connected ? t.unlink : t.link}
        </button>
      </div>

      {message && (
        <p role="status" className={`mt-3 text-sm ${message.ok ? "text-emerald-700" : "text-red-600"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
