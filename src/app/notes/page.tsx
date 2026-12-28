"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useSupabaseSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { api } from "@/lib/apiClient";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Search, Tag, Calendar, Globe, Code2, Trash2, X, RefreshCw, Check, GraduationCap, Layers, Plus, Loader2, Clock } from "lucide-react";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import Toast, { useToast } from "@/app/components/Toast";
import Scene3D from "@/app/components/scene3d/Scene3D";
import drawer from "@/assets/3d/drawer.webp";
import { SkeletonSettings } from "@/app/components/Skeleton";
import { useLanguage } from "../../context/LanguageContext";
import type {
  Note,
  NoteWithRelations,
  Category,
  LearningPath,
} from "@/lib/supabase/types";

interface QuizData {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

interface PathSuggestion {
  categoryName: string;
  noteIds: string[];
}

const LANGUAGE_LABELS: Record<string, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  python: "Python",
  rust: "Rust",
  go: "Go",
  php: "PHP",
  sql: "SQL",
  css: "CSS",
  markup: "HTML",
  json: "JSON",
};

function langLabel(lang: string): string {
  return LANGUAGE_LABELS[lang] || lang.charAt(0).toUpperCase() + lang.slice(1);
}

function formatDate(iso: string, locale = "it-IT"): string {
  return new Date(iso).toLocaleDateString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatNextReview(iso: string | null, language: "it" | "en" = "it"): string {
  if (!iso) return "";
  const diff = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
  if (days <= 0) return language === "en" ? "today" : "oggi";
  if (days === 1) return language === "en" ? "tomorrow" : "domani";
  return language === "en" ? `in ${days} days` : `tra ${days} giorni`;
}

const STRINGS = {
  it: {
    drawer: "Il mio Cassetto",
    notesSaved: "note salvate",
    categoriesWord: "categorie",
    toReview: "da ripassare",
    searchPh: "Cerca nelle note...",
    suggA: "Hai",
    noteWord: "note",
    suggOn: "su",
    suggB: "Raggruppale in un percorso di apprendimento per ripassarle insieme.",
    createPath: "Crea percorso",
    dismissSugg: "Ignora suggerimento",
    allNotes: "Tutte le note",
    toReviewCap: "Da ripassare",
    pendingCats: "In attesa di categorie",
    categories: "Categorie",
    noCatsYet: "Le categorie compaiono qui dopo la prima analisi.",
    paths: "Percorsi",
    noPathsYet: "Crea percorsi per ripassare argomenti correlati.",
    noNotes: "Nessuna nota qui",
    emptyBodyA: "Salva le spiegazioni dall'analisi del codice con il bottone",
    saveToDrawer: "Salva nel cassetto",
    analyzeCode: "Analizza codice",
    noteTitle: "Titolo della nota",
    noCats: "Nessuna categoria ancora —",
    categorizeNow: "categorizza ora",
    reanalyze: "ri-analizza",
    origCode: "Codice originale",
    hideCode: "Nascondi codice",
    showCode: "Mostra codice",
    chars: "caratteri",
    explanation: "Spiegazione",
    reviewLevel: "Livello ripasso",
    nextReview: "Prossimo ripasso:",
    reviewNow: "Ripassa ora",
    relatedNotes: "Note correlate",
    fromChat: "Da chat",
    savedManually: "Salvata manualmente",
    delete: "Elimina",
    expandCode: "Espandi codice",
    extension: "Estensione",
    categorizing: "Categorizzazione...",
    review: "Ripasso",
    reviewVerb: "Ripassa",
    codeNote: "Nota di codice",
    nextReviewShort: "prossimo ripasso",
    quizTitle: "Mini-quiz di ripasso",
    closeQuiz: "Chiudi quiz",
    correct: "Risposta corretta",
    wrong: "Non proprio, ecco il perche:",
    continue: "Continua",
    close: "Chiudi",
    loadError: "Errore caricamento note",
    pathError: "Errore creazione percorso",
    deleteError: "Errore eliminazione",
    renameError: "Errore salvataggio titolo",
    catError: "Errore categorizzazione",
    quizError: "Errore generazione quiz",
    noteDeleted: "Nota eliminata",
    catsUpdated: "Categorie aggiornate",
    pathCreated: "Percorso «{n}» creato",
    confirmDelete: "Eliminare questa nota?",
  },
  en: {
    drawer: "My Drawer",
    notesSaved: "saved notes",
    categoriesWord: "categories",
    toReview: "to review",
    searchPh: "Search notes...",
    suggA: "You have",
    noteWord: "notes",
    suggOn: "on",
    suggB: "Group them into a learning path to review them together.",
    createPath: "Create path",
    dismissSugg: "Dismiss suggestion",
    allNotes: "All notes",
    toReviewCap: "To review",
    pendingCats: "Pending categories",
    categories: "Categories",
    noCatsYet: "Categories will appear here after your first analysis.",
    paths: "Paths",
    noPathsYet: "Create paths to review related topics.",
    noNotes: "No notes here",
    emptyBodyA: "Save explanations from code analysis with the button",
    saveToDrawer: "Save to drawer",
    analyzeCode: "Analyze code",
    noteTitle: "Note title",
    noCats: "No categories yet —",
    categorizeNow: "categorize now",
    reanalyze: "re-analyze",
    origCode: "Original code",
    hideCode: "Hide code",
    showCode: "Show code",
    chars: "characters",
    explanation: "Explanation",
    reviewLevel: "Review level",
    nextReview: "Next review:",
    reviewNow: "Review now",
    relatedNotes: "Related notes",
    fromChat: "From chat",
    savedManually: "Saved manually",
    delete: "Delete",
    expandCode: "Expand code",
    extension: "Extension",
    categorizing: "Categorizing...",
    review: "Review",
    reviewVerb: "Review",
    codeNote: "Code note",
    nextReviewShort: "next review",
    quizTitle: "Quick review quiz",
    closeQuiz: "Close quiz",
    correct: "Correct answer",
    wrong: "Not quite, here's why:",
    continue: "Continue",
    close: "Close",
    loadError: "Failed to load notes",
    pathError: "Failed to create path",
    deleteError: "Failed to delete",
    renameError: "Failed to save title",
    catError: "Categorization failed",
    quizError: "Failed to generate quiz",
    noteDeleted: "Note deleted",
    catsUpdated: "Categories updated",
    pathCreated: "Path «{n}» created",
    confirmDelete: "Delete this note?",
  },
};

export default function NotesPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = STRINGS[language];
  const locale = language === "en" ? "en-US" : "it-IT";
  const { user: sessionUser, status } = useSupabaseSession();

  const [notes, setNotes] = useState<NoteWithRelations[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [dueNotes, setDueNotes] = useState<NoteWithRelations[]>([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<"all" | "pending" | "due">("all");

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [quizNoteId, setQuizNoteId] = useState<string | null>(null);
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);

  const [pathSuggestions, setPathSuggestions] = useState<PathSuggestion[]>([]);
  const [dismissedSuggestions, setDismissedSuggestions] = useState<string[]>([]);
  const [creatingPath, setCreatingPath] = useState<string | null>(null);

  const { toast, showToast } = useToast();

  const loadNotes = useCallback(async () => {
    const data = await api.notes.list({
      q: search.trim() || undefined,
      category: activeCategory || undefined,
      status: activeFilter === "pending" ? "pending" : undefined,
    });
    setNotes(data.notes || []);
  }, [search, activeCategory, activeFilter]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [notesData, catsData, pathsData, dueData] = await Promise.all([
        api.notes.list(),
        api.categories.list(),
        api.paths.list(),
        api.notes.dueReviews(),
      ]);
      setNotes(notesData.notes || []);
      setCategories(catsData.categories || []);
      setPaths(pathsData.paths || []);
      setDueNotes(dueData.notes || []);
    } catch (error) {
      showToast((error as Error).message || t.loadError, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, t.loadError]);

  // Categorizzazione asincrona: alla prima apertura il cassetto recupera
  // le note rimaste in "pending" (non bloccante).
  useEffect(() => {
    if (status !== "authenticated") return;
    loadAll();
    api.notes
      .categorizePending()
      .then(() => {
        // Dopo il batch, ricarica per mostrare le categorie appena assegnate
        loadNotes();
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Ricerca con debounce
  useEffect(() => {
    if (status !== "authenticated") return;
    const timer = setTimeout(() => {
      loadNotes().catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    if (status !== "authenticated") return;
    loadNotes().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, activeFilter]);

  // Suggerimenti di percorsi di apprendimento (leggeri e dismissibili):
  // categorie con almeno 2 note non ancora raggruppate in un percorso.
  useEffect(() => {
    try {
      const dismissed: string[] = JSON.parse(
        localStorage.getItem("semplycode:notes:dismissed-paths") || "[]",
      );
      setDismissedSuggestions(dismissed);
    } catch {
      /* ignore */
    }
  }, []);

  const computedSuggestions = useMemo(() => {
    const byCat = new Map<string, string[]>();
    for (const note of notes) {
      for (const cat of note.categories) {
        const list = byCat.get(cat.name) || [];
        list.push(note.id);
        byCat.set(cat.name, list);
      }
    }
    const existingPathCat = new Set<string>();
    // Se esiste già un percorso con quel nome, non suggerire più
    for (const p of paths) {
      existingPathCat.add(p.title.toLowerCase());
    }
    return [...byCat.entries()]
      .filter(([name, ids]) => ids.length >= 2 && !existingPathCat.has(name.toLowerCase()))
      .filter(([name]) => !dismissedSuggestions.includes(name))
      .map(([categoryName, noteIds]) => ({ categoryName, noteIds }));
  }, [notes, paths, dismissedSuggestions]);

  useEffect(() => {
    setPathSuggestions(computedSuggestions.slice(0, 2));
  }, [computedSuggestions]);

  const dismissSuggestion = (categoryName: string) => {
    const next = [...dismissedSuggestions, categoryName];
    setDismissedSuggestions(next);
    try {
      localStorage.setItem("semplycode:notes:dismissed-paths", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const createPath = async (suggestion: PathSuggestion) => {
    setCreatingPath(suggestion.categoryName);
    try {
      await api.paths.create(suggestion.categoryName, suggestion.noteIds);
      dismissSuggestion(suggestion.categoryName);
      showToast(t.pathCreated.replace("{n}", suggestion.categoryName));
      loadAll();
    } catch (error) {
      showToast((error as Error).message || t.pathError, "error");
    } finally {
      setCreatingPath(null);
    }
  };

  const selectedNote = selectedNoteId
    ? notes.find((n) => n.id === selectedNoteId) || null
    : null;

  // Deep link dall'estensione: /notes?note=<id> apre direttamente la nota
  useEffect(() => {
    if (selectedNoteId) return;
    const params = new URLSearchParams(window.location.search);
    const noteId = params.get("note");
    if (!noteId || !notes.length) return;
    if (notes.some((n) => n.id === noteId)) {
      setSelectedNoteId(noteId);
      window.history.replaceState({}, "", "/notes");
    }
     
  }, [notes, selectedNoteId]);

  // Sincronizzazione: una nota salvata dall'estensione appare qui
  // (polling leggero + refetch al ritorno sul tab; il Realtime è un
  // miglioramento progressivo quando le policy RLS sono applicate).
  useEffect(() => {
    if (status !== "authenticated") return;
    const refreshIfVisible = () => {
      if (!document.hidden) loadNotes().catch(() => {});
    };
    const interval = setInterval(refreshIfVisible, 30000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [status, loadNotes]);

  useEffect(() => {
    if (!sessionUser?.email) return;
     
    let supabase: any = null;
     
    let channel: any = null;
    try {
      supabase = createClient();
      channel = supabase
        .channel(`notes-${sessionUser.email}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notes",
            filter: `user_id=eq.${sessionUser.email}`,
          },
          () => loadNotes().catch(() => {}),
        )
        .subscribe();
    } catch {
      // Realtime non disponibile (es. RLS non ancora applicate): il polling copre.
    }
    return () => {
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, [sessionUser, loadNotes]);

  const openNote = (noteId: string) => {
    setSelectedNoteId(noteId);
    setQuiz(null);
    setQuizAnswer(null);
  };

  const handleDelete = async (noteId: string) => {
    if (!confirm(t.confirmDelete)) return;
    try {
      await api.notes.remove(noteId);
      setSelectedNoteId(null);
      showToast(t.noteDeleted);
      loadAll();
    } catch (error) {
      showToast((error as Error).message || t.deleteError, "error");
    }
  };

  const handleRename = async (noteId: string, title: string) => {
    if (!title.trim()) return;
    try {
      await api.notes.update(noteId, { title: title.trim() });
      loadNotes();
    } catch (error) {
      showToast((error as Error).message || t.renameError, "error");
    }
  };

  const recategorize = async (noteId: string) => {
    try {
      await api.notes.categorize(noteId);
      showToast(t.catsUpdated);
      loadAll();
    } catch (error) {
      showToast((error as Error).message || t.catError, "error");
    }
  };

  // ── Ripasso (quiz) ───────────────────────────────────

  const startQuiz = async (noteId: string) => {
    setQuizLoading(true);
    setQuizAnswer(null);
    try {
      const data = await api.notes.quiz(noteId);
      setQuiz(data.quiz);
      setQuizNoteId(noteId);
    } catch (error) {
      showToast((error as Error).message || t.quizError, "error");
    } finally {
      setQuizLoading(false);
    }
  };

  const answerQuiz = async (optionIndex: number) => {
    const current = quiz;
    if (quizAnswer !== null || !quizNoteId || !current) return;
    setQuizAnswer(optionIndex);
    const correct = optionIndex === current.correct;
    try {
      await api.notes.review(quizNoteId, correct);
    } catch {
      /* il risultato resta mostrato anche se fallisce la registrazione */
    }
    loadAll();
  };

  const closeQuiz = () => {
    setQuiz(null);
    setQuizNoteId(null);
    setQuizAnswer(null);
  };

  // ── Guardia login ─────────────────────────────────────

  if (status === "loading") {
    return (
      <>
        <Navbar />
        <SkeletonSettings />
        <Footer />
      </>
    );
  }

  if (status === "unauthenticated") {
    router.push("/login");
    return (
      <>
        <Navbar />
        <SkeletonSettings />
        <Footer />
      </>
    );
  }

  const visibleNotes = activeFilter === "due" ? dueNotes : notes;

  return (
    <>
      <Navbar />

      <section className="container mx-auto pb-24 pt-28 sm:pt-32">
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <h1 className="mb-2 text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">{t.drawer}</h1>
              <p className="text-ink-2">
                {notes.length} {t.notesSaved} · {categories.length} {t.categoriesWord}
                {dueNotes.length > 0 && ` · ${dueNotes.length} ${t.toReview}`}
              </p>
            </div>
            <div className="relative w-full md:w-80">
              <Search size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPh}
                aria-label={t.searchPh}
                className="h-11 w-full rounded-lg border border-rule-strong bg-surface pl-9 pr-3 text-base text-ink placeholder:text-muted focus:border-brand transition-colors sm:text-sm"
              />
            </div>
          </div>

          {/* Banner suggerimento percorso (leggero e dismissibile) */}
          <AnimatePresence>
            {pathSuggestions.map((s) => (
              <motion.div
                key={s.categoryName}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mb-4 flex items-center gap-3 rounded-xl border border-brand-rule bg-brand-wash px-4 py-3"
              >
                <Layers size={18} strokeWidth={1.5} className="shrink-0 text-brand-ink" />
                <p className="flex-1 text-sm text-ink">
                  {t.suggA} <strong>{s.noteIds.length} {t.noteWord}</strong> {t.suggOn}{" "}
                  <strong>«{s.categoryName}»</strong>. {t.suggB}
                </p>
                <button
                  type="button"
                  onClick={() => createPath(s)}
                  disabled={creatingPath === s.categoryName}
                  className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-on-brand bg-brand hover:opacity-90 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-60"
                >
                  {creatingPath === s.categoryName ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Plus size={14} />
                  )}
                  {t.createPath}
                </button>
                <button
                  type="button"
                  onClick={() => dismissSuggestion(s.categoryName)}
                  className="shrink-0 text-brand-ink hover:text-ink transition-colors"
                  aria-label={t.dismissSugg}
                >
                  <X size={16} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>

          <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
            {/* Sidebar filtri */}
            <aside className="space-y-1">
              <FilterButton
                active={activeFilter === "all" && !activeCategory}
                onClick={() => {
                  setActiveFilter("all");
                  setActiveCategory(null);
                }}
                icon={<Layers size={14} />}
                label={t.allNotes}
                count={notes.length}
              />
              <FilterButton
                active={activeFilter === "due"}
                onClick={() => setActiveFilter("due")}
                icon={<GraduationCap size={14} />}
                label={t.toReviewCap}
                count={dueNotes.length}
              />
              <FilterButton
                active={activeFilter === "pending"}
                onClick={() => setActiveFilter("pending")}
                icon={<Clock size={14} />}
                label={t.pendingCats}
                count={notes.filter((n) => n.status === "pending").length}
              />

              <div className="pt-4">
                <p className="mb-2 px-2.5 text-sm text-muted">
                  {t.categories}
                </p>
                <div className="space-y-1">
                  {categories.length === 0 && (
                    <p className="px-2.5 text-sm text-muted">
                      {t.noCatsYet}
                    </p>
                  )}
                  {categories.map((cat) => {
                    const count = notes.filter((n) =>
                      n.categories.some((c) => c.id === cat.id),
                    ).length;
                    return (
                      <FilterButton
                        key={cat.id}
                        active={activeCategory === cat.id}
                        onClick={() => {
                          setActiveFilter("all");
                          setActiveCategory(activeCategory === cat.id ? null : cat.id);
                        }}
                        icon={<Tag size={13} />}
                        label={cat.name}
                        count={count}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="pt-4">
                <p className="mb-2 px-2.5 text-sm text-muted">
                  {t.paths}
                </p>
                <div className="space-y-1">
                  {paths.length === 0 && (
                    <p className="px-2.5 text-sm text-muted">
                      {t.noPathsYet}
                    </p>
                  )}
                  {paths.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-ink-2 rounded-lg"
                    >
                      <GraduationCap size={13} className="text-brand-ink shrink-0" />
                      <span className="truncate flex-1">{p.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </aside>

            {/* Lista note */}
            <section>
              {loading ? (
                <div className="grid md:grid-cols-2 gap-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-40 rounded-xl bg-raised border border-rule animate-pulse"
                    />
                  ))}
                </div>
              ) : visibleNotes.length === 0 ? (
                <div className="border-t border-rule py-16 text-center">
                  <Scene3D name="drawer" poster={drawer} sizes="240px" className="mx-auto mb-6 w-60 cursor-pointer" />
                  <p className="text-lg font-semibold text-ink">{t.noNotes}</p>
                  <p className="mx-auto mt-1 max-w-sm text-ink-2">
                    {t.emptyBodyA}{" "}
                    <strong>{t.saveToDrawer}</strong>.
                  </p>
                  <Link
                    href="/chat"
                    className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand px-5 text-sm font-medium text-on-brand hover:opacity-90 transition-opacity"
                  >
                    {t.analyzeCode}
                  </Link>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {visibleNotes.map((note, i) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      index={i}
                      onOpen={() => openNote(note.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </section>

      {/* Dettaglio nota */}
      <AnimatePresence>
        {selectedNote && (
          <NoteDetailModal
            key={selectedNote.id}
            note={selectedNote}
            onClose={() => setSelectedNoteId(null)}
            onDelete={() => handleDelete(selectedNote.id)}
            onRename={(title) => handleRename(selectedNote.id, title)}
            onRecategorize={() => recategorize(selectedNote.id)}
            onQuiz={() => startQuiz(selectedNote.id)}
            quizLoading={quizLoading}
          />
        )}
      </AnimatePresence>

      {/* Quiz modal */}
      <AnimatePresence>
        {quiz && (
          <QuizModal
            quiz={quiz}
            answer={quizAnswer}
            onAnswer={answerQuiz}
            onClose={closeQuiz}
          />
        )}
      </AnimatePresence>

      <Toast toast={toast} />

      <Footer />
    </>
  );
}

// ─── Sub-components ────────────────────────────────────

function FilterButton({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 h-9 rounded-lg px-2.5 text-sm transition-colors ${
        active
          ? "bg-raised font-medium text-ink"
          : "text-ink-2 hover:bg-raised"
      }`}
    >
      <span className={active ? "text-ink" : "text-muted"}>{icon}</span>
      <span className="truncate flex-1 text-left">{label}</span>
      <span className="font-mono text-xs tabular-nums text-muted">
        {count}
      </span>
    </button>
  );
}

function NoteCard({
  note,
  index,
  onOpen,
}: {
  note: NoteWithRelations;
  index: number;
  onOpen: () => void;
}) {
  const { language } = useLanguage();
  const t = STRINGS[language];
  const locale = language === "en" ? "en-US" : "it-IT";
  const [expanded, setExpanded] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.15), ease: [0.22, 1, 0.36, 1] }}
      onClick={onOpen}
      className="cursor-pointer rounded-xl border border-rule bg-surface p-5 hover:border-rule-strong transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] font-semibold text-muted">
              {langLabel(note.language)}
            </span>
            {note.source_type === "extension" && (
              <span className="inline-flex items-center gap-1 text-[11px] text-ink-2 bg-raised rounded-full px-2 py-0.5">
                <Globe size={10} /> {t.extension}
              </span>
            )}
            {note.status === "pending" && (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-full px-2 py-0.5">
                {t.categorizing}
              </span>
            )}
            {note.due && (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-full px-2 py-0.5">
                {t.review}
              </span>
            )}
          </div>
          <h3 className="font-semibold text-ink leading-snug line-clamp-2">
            {note.title || t.codeNote}
          </h3>
          <div className="mt-2 text-[11px] text-muted flex items-center gap-2">
            <Calendar size={11} /> {formatDate(note.created_at, locale)}
            {note.next_review_at && (
              <>
                <span>·</span>
                <GraduationCap size={11} /> {t.nextReviewShort} {formatNextReview(note.next_review_at, language)}
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(!expanded);
          }}
          className="shrink-0 text-muted hover:text-ink transition-colors"
          aria-label={t.expandCode}
        >
          <Code2 size={16} />
        </button>
      </div>

      {expanded && (
        <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-[#0f172a] text-slate-200 text-xs p-3 font-mono leading-relaxed">
          {note.snippet_code}
        </pre>
      )}

      {note.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {note.categories.slice(0, 3).map((cat) => (
            <span
              key={cat.id}
              className="text-[11px] font-medium text-ink-2 bg-raised rounded-md px-2 py-0.5"
            >
              {cat.name}
            </span>
          ))}
          {note.categories.length > 3 && (
            <span className="text-[11px] text-muted">
              +{note.categories.length - 3}
            </span>
          )}
        </div>
      )}
    </motion.div>
  );
}

// L'indirizzo arriva dall'estensione: può non essere un URL valido.
function sourceHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function NoteDetailModal({
  note,
  onClose,
  onDelete,
  onRename,
  onRecategorize,
  onQuiz,
  quizLoading,
}: {
  note: NoteWithRelations;
  onClose: () => void;
  onDelete: () => void;
  onRename: (title: string) => void;
  onRecategorize: () => void;
  onQuiz: () => void;
  quizLoading: boolean;
}) {
  const { language } = useLanguage();
  const t = STRINGS[language];
  const locale = language === "en" ? "en-US" : "it-IT";
  const [title, setTitle] = useState(note.title);
  const [showCode, setShowCode] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="bg-surface rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => title.trim() && onRename(title)}
                className="font-semibold text-ink text-lg w-full bg-transparent focus:outline-none focus:border-b focus:border-brand px-0.5"
                aria-label={t.noteTitle}
              />
              <p className="text-[11px] text-muted">
                {langLabel(note.language)} · {formatDate(note.created_at, locale)}
                {note.source_url && (
                  <span className="ml-2 inline-flex items-center gap-1 text-brand-ink">
                    <Globe size={10} /> {sourceHost(note.source_url)}
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onQuiz}
              disabled={quizLoading}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-brand bg-brand hover:opacity-90 rounded-lg px-3 py-2 transition-colors disabled:opacity-60"
            >
              {quizLoading ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <GraduationCap size={13} />
              )}
              {t.reviewVerb}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-muted hover:text-ink rounded-lg hover:bg-raised transition-colors"
              aria-label={t.close}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Categorie */}
          <div>
            <p className="mb-2 text-sm font-medium text-ink">
              {t.categories}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {note.categories.length === 0 && (
                <span className="text-xs text-muted">
                  {t.noCats}{" "}
                  <button
                    type="button"
                    onClick={onRecategorize}
                    className="text-brand-ink font-semibold hover:underline"
                  >
                    {t.categorizeNow}
                  </button>
                </span>
              )}
              {note.categories.map((cat) => (
                <span
                  key={cat.id}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 bg-raised rounded-md px-2.5 py-1"
                >
                  <Tag size={11} /> {cat.name}
                </span>
              ))}
              {note.categories.length > 0 && (
                <button
                  type="button"
                  onClick={onRecategorize}
                  className="text-[11px] text-muted hover:text-ink flex items-center gap-1 px-1 transition-colors"
                >
                  <RefreshCw size={11} /> {t.reanalyze}
                </button>
              )}
            </div>
          </div>

          {/* Codice */}
          <div>
            <p className="mb-2 text-sm font-medium text-ink ">
              {t.origCode}
            </p>
            <div className="rounded-xl border border-rule overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCode(!showCode)}
                className="w-full px-3 py-1.5 text-[11px] text-muted bg-raised text-left transition-colors"
              >
                {showCode ? t.hideCode : t.showCode} ({note.snippet_code.length} {t.chars})
              </button>
              {showCode && (
                <pre className="max-h-72 overflow-auto bg-[#0f172a] text-slate-200 text-xs p-4 font-mono leading-relaxed">
                  {note.snippet_code}
                </pre>
              )}
            </div>
          </div>

          {/* Spiegazione */}
          <div>
            <p className="mb-2 text-sm font-medium text-ink ">
              {t.explanation}
            </p>
            <div className="text-sm text-ink-2 leading-relaxed notes-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']}>{note.explanation}</ReactMarkdown>
            </div>
          </div>

          {/* Ripasso */}
          {note.leitner_box > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 flex items-center justify-between">
              <p className="text-sm text-amber-700 dark:text-amber-400">
                {t.reviewLevel}{" "}
                <strong>
                  {"●".repeat(note.leitner_box)}
                  {"○".repeat(4 - note.leitner_box)}
                </strong>
                {note.next_review_at && (
                  <span className="block text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                    {t.nextReview} {formatNextReview(note.next_review_at, language)}
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={onQuiz}
                className="text-xs font-semibold text-amber-700 dark:text-amber-400 border border-amber-500/30 rounded-lg px-3 py-1.5 hover:bg-amber-500/10 transition-colors"
              >
                {t.reviewNow}
              </button>
            </div>
          )}

          {/* Note correlate */}
          {note.related && note.related.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-ink">
                {t.relatedNotes}
              </p>
              <div className="space-y-2">
                {note.related.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex items-center gap-2 text-sm text-ink-2 bg-raised border border-rule rounded-xl px-3 py-2"
                  >
                    <Layers size={13} className="text-brand-ink shrink-0" />
                    <span className="truncate flex-1">{rel.title}</span>
                    <span className="text-[11px] text-muted shrink-0">
                      {rel.categories.map((c) => c.name).join(", ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-rule">
          <p className="text-[11px] text-muted">
            {note.source_ref ? `${t.fromChat}: ${note.source_ref}` : t.savedManually}
          </p>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 rounded-lg px-3 py-2 transition-colors"
          >
            <Trash2 size={13} /> {t.delete}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function QuizModal({
  quiz,
  answer,
  onAnswer,
  onClose,
}: {
  quiz: QuizData;
  answer: number | null;
  onAnswer: (i: number) => void;
  onClose: () => void;
}) {
  const answered = answer !== null;
  const isCorrect = answered && answer === quiz.correct;
  const { language } = useLanguage();
  const t = STRINGS[language];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="bg-surface rounded-2xl w-full max-w-lg p-6 shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-brand-ink">
            <GraduationCap className="w-5 h-5" />
            <h3 className="font-semibold text-ink">{t.quizTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-muted hover:text-ink rounded-lg hover:bg-raised transition-colors"
            aria-label={t.closeQuiz}
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-ink font-medium mb-4">{quiz.question}</p>

        <div className="space-y-2">
          {quiz.options.map((option, i) => {
            let className =
              "w-full text-left text-sm px-4 py-3 rounded-xl border transition-colors ";
            if (!answered) {
              className += "border-rule text-ink-2 hover:border-rule-strong hover:bg-raised";
            } else if (i === quiz.correct) {
              className += "border-brand bg-brand-wash text-brand-ink";
            } else if (i === answer) {
              className += "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400";
            } else {
              className += "border-rule text-muted";
            }
            return (
              <button
                key={i}
                type="button"
                disabled={answered}
                onClick={() => onAnswer(i)}
                className={className}
              >
                <span className="inline-flex items-center gap-2">
                  <span className="font-mono text-xs opacity-70">{"ABCD"[i]}.</span>
                  {option}
                  {answered && i === quiz.correct && (
                    <Check size={15} className="text-brand-ink" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {answered && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mt-4 rounded-xl px-4 py-3 text-sm ${
              isCorrect
                ? "bg-brand-wash border border-brand-rule text-brand-ink"
                : "bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400"
            }`}
          >
            <p className="font-semibold mb-1">
              {isCorrect ? t.correct : t.wrong}
            </p>
            {quiz.explanation}
            <div className="flex justify-end mt-3">
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-semibold text-on-brand bg-brand hover:opacity-90 rounded-lg px-3 py-1.5 transition-colors"
              >
                {t.continue}
              </button>
            </div>
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  );
}
