"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

type Agent = { slug: string; name: string; owned: boolean };
type Reply = { agents?: Agent[]; reply?: string; url?: string; error?: string; connected?: boolean };

const STRINGS = {
  it: {
    title: "Passa a un agente",
    close: "Chiudi",
    loading: "Carico i tuoi agenti…",
    intro: "Collega AgentCloud per far lavorare un agente su questa analisi: può scriverne la documentazione, un post tecnico o una lista di attività.",
    link: "Collega AgentCloud",
    agent: "Agente",
    mine: "I tuoi agenti",
    others: "Altri agenti",
    task: "Cosa deve fare",
    placeholder: "Scrivine la documentazione per il README",
    note: "Inviamo ad AgentCloud solo questa risposta e la tua richiesta. Usa i crediti di AgentCloud.",
    send: "Invia all’agente",
    working: "L’agente sta lavorando…",
    failed: "AgentCloud non ha risposto. Riprova tra poco.",
  },
  en: {
    title: "Hand to an agent",
    close: "Close",
    loading: "Loading your agents…",
    intro: "Link AgentCloud to have an agent work on this analysis: it can turn it into documentation, a technical post or a to-do list.",
    link: "Link AgentCloud",
    agent: "Agent",
    mine: "Your agents",
    others: "Other agents",
    task: "What should it do",
    placeholder: "Write the README documentation for it",
    note: "We only send AgentCloud this answer and your request. It uses your AgentCloud credits.",
    send: "Send to the agent",
    working: "The agent is working…",
    failed: "AgentCloud didn't answer. Try again shortly.",
  },
};

async function api(path: string, init?: RequestInit): Promise<{ ok: boolean; data: Reply }> {
  const res = await fetch(`/api/agentcloud${path}`, { headers: { "Content-Type": "application/json" }, ...init });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

const FIELD =
  "mt-1.5 w-full rounded-xl border border-emerald-900/40 bg-[#061014] px-3 py-2.5 text-sm font-normal text-gray-100 outline-none focus:border-primary disabled:opacity-60";
const PRIMARY =
  "w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm disabled:opacity-50";

/** Passa una risposta della chat a un agente di AgentCloud e ne riporta la risposta. */
export default function AgentHandoffDialog({
  text,
  onClose,
  onReply,
}: {
  text: string;
  onClose: () => void;
  onReply: (agentName: string, instruction: string, reply: string) => void;
}) {
  const { language } = useLanguage();
  const t = STRINGS[language];
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [connected, setConnected] = useState(true);
  const [slug, setSlug] = useState("");
  const [instruction, setInstruction] = useState("");
  // Stringa vuota: errore senza un motivo dal server, si mostra il testo generico.
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // `showModal` dà blocco del focus, Esc e sfondo inerte senza codice nostro.
    dialog.current?.showModal();
    api("/agents")
      .then(({ ok, data }) => {
        const list = (ok && data.agents) || [];
        setSlug(list[0]?.slug ?? ""); // l'elenco arriva con gli agenti attivi per primi
        setAgents(list);
        if (ok) return;
        setConnected(data.connected !== false);
        if (data.connected !== false) setError(data.error ?? "");
      })
      .catch(() => {
        setAgents([]);
        setError("");
      });
    return () => abort.current?.abort();
  }, []);

  const connect = async () => {
    setBusy(true);
    const { data } = await api("/connect", { method: "POST" }).catch(() => ({ data: {} as Reply }));
    if (data.url) {
      window.location.href = data.url;
      return;
    }
    setError("");
    setBusy(false);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const agent = agents?.find((a) => a.slug === slug);
    if (!agent) return;
    setBusy(true);
    setError(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const { ok, data } = await api("/agents", {
        method: "POST",
        body: JSON.stringify({ agent: slug, instruction, text }),
        signal: controller.signal,
      });
      if (ok && data.reply) return onReply(agent.name, instruction.trim(), data.reply);
      if (data.connected === false) setConnected(false);
      setError(data.error ?? "");
    } catch {
      if (controller.signal.aborted) return;
      setError("");
    }
    setBusy(false);
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="handoff-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-emerald-900/40 bg-[#0d1117] p-6 text-gray-300 shadow-2xl backdrop:bg-black/70"
    >
      <div className="flex items-start justify-between gap-4">
        <h3 id="handoff-title" className="text-lg font-bold text-white">{t.title}</h3>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t.close}
          className="p-1 rounded-lg text-gray-400 hover:text-white"
        >
          <X size={16} />
        </button>
      </div>

      {agents === null ? (
        <p role="status" className="mt-5 flex items-center gap-2 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> {t.loading}
        </p>
      ) : !connected ? (
        <button type="button" onClick={connect} disabled={busy} className={`${PRIMARY} mt-5`}>
          {busy && <Loader2 size={16} className="animate-spin" />} {t.link}
        </button>
      ) : agents.length > 0 ? (
        <form onSubmit={send} className="mt-4 space-y-4">
          <label className="block text-sm font-semibold">
            {t.agent}
            <select value={slug} onChange={(e) => setSlug(e.target.value)} disabled={busy} className={FIELD}>
              {[true, false].map((owned) => {
                const group = agents.filter((a) => a.owned === owned);
                return group.length > 0 && (
                  <optgroup key={String(owned)} label={owned ? t.mine : t.others}>
                    {group.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
                  </optgroup>
                );
              })}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            {t.task}
            <textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              required
              maxLength={1000}
              rows={3}
              disabled={busy}
              placeholder={t.placeholder}
              className={FIELD}
            />
          </label>
          <p className="text-xs text-gray-400">{t.note}</p>
          <button type="submit" disabled={busy || !instruction.trim()} className={PRIMARY}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? t.working : t.send}
          </button>
        </form>
      ) : null}

      {!connected && error === null && <p className="mt-4 text-sm leading-relaxed text-gray-400">{t.intro}</p>}
      {error !== null && <p role="alert" className="mt-4 text-sm text-red-400">{error || t.failed}</p>}
    </dialog>
  );
}
