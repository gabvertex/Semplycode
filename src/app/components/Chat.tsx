/* eslint-disable @next/next/no-location-assign-relative-destination */
/* eslint-disable @next/next/no-img-element */
/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useState, useEffect, useRef, ChangeEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, DragEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSupabaseSession } from "@/lib/auth";
import AgentHandoffDialog from "./AgentHandoffDialog";
import { createClient } from "@/lib/supabase/client";
import dynamic from "next/dynamic";
import EditorWrapper from "./EditorWrapper";
import Onboarding, { ONBOARDING_KEY } from "./Onboarding";
import QuotaBadge from "./QuotaBadge";
import CodeApplyModal from "./playground/CodeApplyModal";
import ModePicker from "./ModePicker";
import { buildAnalysisSystemPrompt, buildFilesPrompt, REVIEWER_DEPTH_RULES, getAnalysisTypeLabels, getAnalysisTypeDescriptions } from "@/lib/analysisPrompts";
import { postChat, postChatStream } from "@/lib/playgroundApi";
import { mergeSuggestion } from "@/lib/codeMerge";
import {
  MessageSquare,
  Terminal,
  Brain,
  Trash2,
  User,
  BarChart3,
  Settings,
  ChevronDown,
  PanelRightClose,
  PanelRightOpen,
  Menu,
  X,
  Cpu,
  Wand2,
  Plus,
  Send,
  Upload,
  FileText,
  Download,
  Share2,
  Github,
  Archive,
  Bookmark,
  Bot,
  AlertCircle,
  Search,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Loader2,
  PenLine,
  Folder,
  FolderPlus,
  FolderKanban,
  ChevronRight,
  FileCode,
  FolderInput,
  FolderX,
  Pin,
  PinOff,
} from "lucide-react";
import { debounce } from "lodash";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  ChatProject,
  loadProjectsFromStorage,
  loadChatProjectMap,
  createProject,
  deleteProject,
  renameProject,
  assignChatToProject,
  PROJECT_COLORS,
  getProjectColor,
} from "@/lib/projectStore";
import {
  exportChatAsMarkdown,
  exportCodeOnly,
} from "@/lib/exportUtils";

const MAX_UPLOAD_FILES = 50;
const MAX_UPLOAD_FILE_SIZE = 100 * 1024;
const IGNORED_PATH_SEGMENTS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "__pycache__",
  "vendor",
  "coverage",
  ".idea",
  ".vscode",
  ".turbo",
  ".parcel-cache",
]);
const ALLOWED_CODE_EXTENSIONS = [
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "java",
  "cpp",
  "c",
  "go",
  "rs",
  "php",
  "sql",
  "css",
  "html",
  "json",
];

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  _streamed?: boolean;
}

interface FileInfo {
  name: string;
  /** Percorso relativo (es. "src/App.tsx") quando caricato da cartella/progetto, altrimenti uguale a name. */
  path?: string;
  content: string;
  language: string;
}

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (success: (f: File) => void, error?: (e: Error) => void) => void;
  createReader?: () => FileSystemDirectoryReaderLike | undefined;
}

interface FileSystemDirectoryReaderLike {
  readEntries: (
    success: (entries: FileSystemEntryLike[]) => void,
    error?: (e: Error) => void,
  ) => void;
}

interface ApplyModalState {
  oldCode: string;
  newCode: string;
  /** Indice del file attivo al momento della preview; null = nessun file caricato (editor singolo). */
  fileIndex: number | null;
  filePath?: string;
}

interface LimitModalState {
  message: string;
  code?: string;
}

interface ChatHistoryItem {
  _id: string;
  title: string;
  messages?: Message[];
  language?: string;
}

/** Una conversazione aperta: ognuna ha la sua risposta in corso, anche se non è quella a schermo. */
interface ChatThread {
  messages: Message[];
  startedAt: number | null;
  chatId: string | null;
  /** Codice analizzato: apre la chat salvata, ma non si vede nel pannello. */
  intro?: Message;
  editor?: { code: string; files: FileInfo[]; fileIndex: number; language: string };
}

const EMPTY_THREAD: ChatThread = { messages: [], startedAt: null, chatId: null };

const RunningIcon = ({ label }: { label: string }) => (
  <Loader2 size={13} role="img" aria-label={label} className="animate-spin text-brand-ink shrink-0" />
);

interface RenameState {
  chatId: string;
  title: string;
}

interface UserInfo {
  id?: string;
  firstName: string;
  lastName: string;
  email: string;
  image: string | null;
}

interface FormattedAIResponseProps {
  content: string;
  onLineClick?: (line: number) => void;
  enableTyping?: boolean;
  highlightedLine?: number | null;
}

const detectLanguageFromFilename = (filename: string): string => {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    js: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    py: "python",
    java: "java",
    cpp: "cpp",
    c: "c",
    go: "go",
    rs: "rust",
    php: "php",
    sql: "sql",
    css: "css",
    html: "markup",
    json: "json",
  };
  return map[ext] || "javascript";
};

const buildCombinedCodeFromFiles = (files: FileInfo[]): string =>
  files
    .map(
      (f) =>
        `// ========== ${f.path ?? f.name} (${f.language}) ==========\n${f.content.trim()}`,
    )
    .join("\n\n");

const getDisplayPath = (file: File): string =>
  (file as File & { _relativePath?: string })._relativePath ||
  (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
  file.name;

const getBasename = (p: string): string => p.split("/").pop() || p;

const shouldIgnorePath = (displayPath: string): boolean => {
  const segments = displayPath.split("/").slice(0, -1);
  if (segments.some((s) => IGNORED_PATH_SEGMENTS.has(s))) return true;
  const base = getBasename(displayPath);
  if (base === ".DS_Store" || base === "package-lock.json" || base === "yarn.lock") return true;
  return false;
};

const isAllowedCodeFile = (filename: string): boolean => {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  return ALLOWED_CODE_EXTENSIONS.includes(ext);
};

const readEntriesAsync = (reader: FileSystemDirectoryReaderLike): Promise<FileSystemEntryLike[]> =>
  new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject);
  });

const readAllEntries = async (reader: FileSystemDirectoryReaderLike): Promise<FileSystemEntryLike[]> => {
  const all: FileSystemEntryLike[] = [];
  for (;;) {
    const batch = await readEntriesAsync(reader);
    if (batch.length === 0) break;
    all.push(...batch);
  }
  return all;
};

const traverseFileSystemEntry = async (entry: FileSystemEntryLike, basePath = ""): Promise<File[]> => {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      try {
        entry.file?.((f) => resolve(f), reject);
      } catch (e) {
        reject(e);
      }
    });
    const rel = basePath ? `${basePath}/${entry.name}` : entry.name;
    (file as File & { _relativePath?: string })._relativePath = (entry.fullPath || `/${rel}`).replace(/^\//, "");
    return [file];
  }
  if (entry.isDirectory) {
    const reader = entry.createReader?.();
    if (!reader) return [];
    const children = await readAllEntries(reader);
    const nextBase = basePath ? `${basePath}/${entry.name}` : entry.name;
    const out: File[] = [];
    for (const child of children) {
      out.push(...(await traverseFileSystemEntry(child, nextBase)));
    }
    return out;
  }
  return [];
};

/** Raccoglie i File anche quando l'utente trascina cartelle / interi progetti. */
const collectFilesFromDataTransfer = async (dt: DataTransfer): Promise<File[]> => {
  try {
    const items = Array.from(dt.items || []);
    const entries = items
      .map((it) => {
        const anyItem = it as DataTransferItem & {
          webkitGetAsEntry?: () => unknown;
          getAsEntry?: () => unknown;
        };
        const raw = anyItem.webkitGetAsEntry?.call(it) ?? anyItem.getAsEntry?.call(it) ?? null;
        return raw as FileSystemEntryLike | null;
      })
      .filter((e): e is FileSystemEntryLike => !!e && typeof e === "object");
    if (entries.length > 0 && entries.some((e) => e.isDirectory)) {
      const out: File[] = [];
      for (const entry of entries) {
        out.push(...(await traverseFileSystemEntry(entry)));
      }
      if (out.length > 0) return out;
    }
  } catch {
    // fallback sotto
  }
  return Array.from(dt.files || []);
};

const FormattedAIResponse = ({
  content,
  onLineClick,
  enableTyping = false,
  highlightedLine = null,
}: FormattedAIResponseProps) => {
  const { language: uiLang } = useLanguage();
  const tResp = {
    it: { apply: "Applica", code: "codice", line: "riga" },
    en: { apply: "Apply", code: "code", line: "line" },
  }[uiLang];
  const [displayedContent, setDisplayedContent] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (!content) {
      setDisplayedContent("");
      setIsTyping(false);
      return;
    }

    // Lo streaming anima già il messaggio: l'effetto typing ridondante
    // causava re-render Markdown a ogni tick + salti di scroll. Mostra subito.
    if (!enableTyping || content.length > 200) {
      setDisplayedContent(content);
      setIsTyping(false);
      return;
    }

    setDisplayedContent("");
    setIsTyping(true);

    let i = 0;
    const tickMs = 32;
    const timer = setInterval(() => {
      const increment =
        content.length > 800 ? 3 : content.length > 300 ? 2 : 1;
      i += increment;
      setDisplayedContent(content.slice(0, i));
      if (i >= content.length) {
        setDisplayedContent(content);
        setIsTyping(false);
        clearInterval(timer);
      }
    }, tickMs);
    return () => clearInterval(timer);
  }, [content, enableTyping]);

  const processContent = (text: string): string => {
    return text.replace(/(?:riga|line|linea)\s+(\d+)/gi, (match, lineNum) => {
      const line = parseInt(lineNum, 10);
      if (line > 0) {
        return `%%LINE:${line}%%`;
      }
      return match;
    });
  };

  const handleClick = (e: ReactMouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === "BUTTON" && target.dataset.line) {
      const lineNum = parseInt(target.dataset.line, 10);
      if (onLineClick && lineNum > 0) {
        onLineClick(lineNum);
      }
    }
  };

  const processedContent = processContent(displayedContent);

  const RenderContent = () => {
    const parts = processedContent.split(/(%%LINE:\d+%%)/g);

    const markdownParts: string[] = [];
    const lineButtons: number[] = [];

    parts.forEach((part) => {
      const match = part.match(/%%LINE:(\d+)%%/);
      if (match) {
        lineButtons.push(parseInt(match[1], 10));
      } else if (part) {
        markdownParts.push(part);
      }
    });

    const markdownText = markdownParts.join("");

    const mdComponents: Record<string, React.ComponentType<Record<string, unknown>>> = {
      pre: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
      h1: ({ ...props }) => (
        <h1
          className="text-base font-semibold text-ink mb-3 mt-1 first:mt-0"
          {...props}
        />
      ),
      h2: ({ ...props }) => (
        <h2
          className="text-[15px] font-semibold text-ink mt-6 mb-3 first:mt-0 pt-4 border-t border-rule first:border-t-0 first:pt-0"
          {...props}
        />
      ),
      h3: ({ ...props }) => (
        <h3
          className="text-sm font-semibold text-brand-ink mt-4 mb-2 first:mt-0"
          {...props}
        />
      ),
      h4: ({ ...props }) => (
        <h4
          className="text-sm font-medium text-ink mt-3 mb-1.5"
          {...props}
        />
      ),
      p: ({ ...props }) => (
        <p
          className="mb-3 last:mb-0 text-sm leading-relaxed text-ink-2"
          {...props}
        />
      ),
      ul: ({ ...props }) => (
        <ul
          className="my-3 space-y-2 pl-5 list-disc marker:text-brand-ink text-ink-2"
          {...props}
        />
      ),
      ol: ({ ...props }) => (
        <ol
          className="my-3 space-y-2 pl-5 list-decimal text-sm text-ink-2 marker:text-brand-ink"
          {...props}
        />
      ),
      li: ({ children, ...props }: { children?: React.ReactNode }) => (
        <li
          className="text-sm leading-relaxed [&>p]:mb-1.5 [&>p]:last:mb-0"
          {...props}
        >
          {children}
        </li>
      ),
      blockquote: ({ ...props }) => (
        <blockquote
          className="my-3 pl-3 border-l-2 border-brand-rule text-ink-2 text-sm"
          {...props}
        />
      ),
      hr: () => <hr className="my-5 border-rule" />,
      strong: ({ ...props }) => (
        <strong className="font-semibold text-brand-ink" {...props} />
      ),
      em: ({ ...props }) => (
        <em className="text-ink-2 not-italic" {...props} />
      ),
      a: ({ ...props }) => (
        <a
          className="text-brand-ink underline underline-offset-2 hover:text-ink"
          target="_blank"
          rel="noopener noreferrer"
          {...props}
        />
      ),
      table: ({ ...props }) => (
        <div className="my-4 overflow-x-auto rounded-lg border border-rule">
          <table className="w-full text-xs text-left" {...props} />
        </div>
      ),
      thead: ({ ...props }) => (
        <thead className="bg-brand-wash text-ink-2 text-[11px]" {...props} />
      ),
      th: ({ ...props }) => (
        <th className="px-3 py-2 font-semibold border-b border-rule" {...props} />
      ),
      td: ({ ...props }) => (
        <td className="px-3 py-2 border-b border-rule text-ink-2" {...props} />
      ),
      code: ({ className, children, ...props }: { inline?: boolean; className?: string; children?: React.ReactNode }) => {
        const match = /language-(\w+)/.exec(className || "");
        // react-markdown v10: niente più prop `inline`. Inline = senza language-xxx.
        if (!match) {
          return (
            <code
              className="bg-brand-wash px-1.5 py-0.5 rounded text-brand-ink text-[13px] font-mono whitespace-nowrap"
              {...props}
            >
              {children}
            </code>
          );
        }
        const lang = match?.[1] || tResp.code;
        const raw = Array.isArray(children)
          ? children.join("")
          : String(children ?? "").replace(/\n$/, "");
        // Fenced di una sola riga corta: pill compatta invece della card.
        if (!raw.includes("\n") && raw.trim().length > 0 && raw.trim().length < 80) {
          return (
            <code className="bg-brand-wash px-1.5 py-0.5 rounded text-brand-ink text-[13px] font-mono whitespace-nowrap">
              {raw.trim()}
            </code>
          );
        }

        return (
          <div className="my-4 w-full max-w-full rounded-xl overflow-hidden border border-rule bg-page">
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-brand-wash border-b border-rule">
              <span className="text-[11px] font-mono text-muted truncate">
                {lang}
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  className="text-[11px] px-2.5 py-1 rounded-md bg-brand-wash text-brand-ink hover:bg-brand/20 transition-colors"
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(raw);
                    } catch {
                      // clipboard non disponibile
                    }
                  }}
                >
                  {uiLang === "en" ? "Copy" : "Copia"}
                </button>
                <button
                  type="button"
                  className="text-[11px] px-2.5 py-1 rounded-md bg-brand text-on-brand hover:opacity-90 transition-colors"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent("semplycode:previewApply", {
                        detail: { code: raw },
                      }),
                    );
                  }}
                >
                  {tResp.apply}
                </button>
              </span>
            </div>
            <pre className="p-4 overflow-x-auto m-0 max-h-80">
              <code className="text-[13px] font-mono leading-relaxed text-ink whitespace-pre">
                {children}
              </code>
            </pre>
          </div>
        );
      },
    };

    return (
      <>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={mdComponents}
        >
          {markdownText}
        </ReactMarkdown>
        {lineButtons.map((lineNum, i) => (
          <button
            key={`btn-${i}`}
            type="button"
            data-line={lineNum}
            className={`inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${highlightedLine === lineNum
                ? "bg-brand-wash text-brand-ink border-brand-rule "
                : "bg-brand-wash text-brand-ink border-brand-rule hover:bg-brand/20 hover:text-ink"
              }`}
            onClick={() => onLineClick?.(lineNum)}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-brand shrink-0" />
            {tResp.line} {lineNum}
          </button>
        ))}
      </>
    );
  };

  return (
    <div
      className="relative text-left ai-response-markdown [&>*:first-child]:mt-0"
      onClick={handleClick}
    >
      <RenderContent />
      {isTyping && (
        <span className="inline-block w-1.5 h-3.5 bg-brand ml-0.5 animate-pulse align-middle"></span>
      )}
    </div>
  );
};

interface ChatMessageProps {
  message: Message;
  onLineClick?: (line: number) => void;
  enableTyping?: boolean;
  onRegenerate?: () => void;
  onSave?: () => void;
  onHandoff?: () => void;
  highlightedLine?: number | null;
  userAvatar?: string | null;
  userName?: string;
}

const ChatMessage = ({ message, onLineClick, enableTyping, onRegenerate, onSave, onHandoff, highlightedLine, userAvatar, userName }: ChatMessageProps) => {
  const { language: uiLang } = useLanguage();
  const tMsg = {
    it: {
      copyReply: "Copia risposta",
      copied: "Copiato",
      copy: "Copia",
      useful: "Utile",
      notUseful: "Non utile",
      saveToNotes: "Salva nel cassetto",
      save: "Salva",
      regenerate: "Rielabora",
      handoff: "Passa a un agente",
      you: "Tu",
    },
    en: {
      copyReply: "Copy reply",
      copied: "Copied",
      copy: "Copy",
      useful: "Helpful",
      notUseful: "Not helpful",
      saveToNotes: "Save to drawer",
      save: "Save",
      regenerate: "Regenerate",
      handoff: "Hand to an agent",
      you: "You",
    },
  }[uiLang];
  const isUser = message.role === "user";
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<"liked" | "disliked" | null>(null);
  // Nasconde eventuali residui di ragionamento (<think>) anche nella cronologia caricata.
  const displayContent = isUser ? message.content : stripThinking(message.content);

  const handleCopy = () => {
    navigator.clipboard.writeText(displayContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const userInitial = (userName || "U").trim().charAt(0).toUpperCase() || "U";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex w-full gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
    >
      {!isUser && (
        <div className="shrink-0 w-8 h-8 rounded-full overflow-hidden bg-brand-wash border border-brand-rule flex items-center justify-center mt-1">
          <img
            src="/semplycode.png"
            alt="Semplycode AI"
            className="w-full h-full object-cover"
          />
        </div>
      )}
      <div
        className={`${isUser ? "max-w-[min(100%,42rem)]" : "flex-1 min-w-0"} rounded-2xl ${isUser
            ? "bg-brand-wash border border-brand-rule text-ink px-4 py-3"
            : "bg-raised border border-rule text-ink-2 px-5 py-4"
          }`}
      >
        {!isUser && (
          <div className="flex items-center justify-between mb-3">
            <p className="text-[11px] font-semibold text-brand-ink">
              Semplycode AI
            </p>
          </div>
        )}
        {isUser ? (
          <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-break-word">
            {message.content}
          </p>
        ) : (
          <>
            <FormattedAIResponse
              content={displayContent}
              onLineClick={onLineClick}
              enableTyping={enableTyping}
              highlightedLine={highlightedLine}
            />
            {displayContent && (
              <div className="flex flex-wrap items-center gap-1 mt-3 pt-2 border-t border-rule">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] text-muted hover:text-ink rounded-md hover:bg-raised transition-colors"
                  title={tMsg.copyReply}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? tMsg.copied : tMsg.copy}
                </button>
                <button
                  type="button"
                  onClick={() => setFeedback(feedback === "liked" ? null : "liked")}
                  className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded-md transition-colors ${feedback === "liked" ? "text-brand-ink bg-brand-wash" : "text-muted hover:text-ink hover:bg-raised"
                    }`}
                  title={tMsg.useful}
                >
                  <ThumbsUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setFeedback(feedback === "disliked" ? null : "disliked")}
                  className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded-md transition-colors ${feedback === "disliked" ? "text-red-600 dark:text-red-400 bg-red-500/10" : "text-muted hover:text-ink hover:bg-raised"
                    }`}
                  title={tMsg.notUseful}
                >
                  <ThumbsDown size={12} />
                </button>
                {onSave && (
                  <button
                    type="button"
                    onClick={onSave}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] text-muted hover:text-ink rounded-md hover:bg-raised transition-colors"
                    title={tMsg.saveToNotes}
                  >
                    <Bookmark size={12} />
                    {tMsg.save}
                  </button>
                )}
                {onHandoff && (
                  <button
                    type="button"
                    onClick={onHandoff}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] text-muted hover:text-ink rounded-md hover:bg-raised transition-colors"
                  >
                    <Bot size={12} />
                    {tMsg.handoff}
                  </button>
                )}
                {onRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] text-muted hover:text-ink rounded-md hover:bg-raised transition-colors ml-auto"
                    title={tMsg.regenerate}
                  >
                    <RefreshCw size={12} />
                    {tMsg.regenerate}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {isUser && (
        <div
          className="shrink-0 w-8 h-8 rounded-full overflow-hidden bg-brand-wash border border-brand-rule flex items-center justify-center mt-1"
          title={userName || tMsg.you}
        >
          {userAvatar ? (
            <img
              src={userAvatar}
              alt={userName || tMsg.you}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-xs font-semibold text-brand-ink">{userInitial}</span>
          )}
        </div>
      )}
    </motion.div>
  );
};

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

function getLanguageLabel(lang: string): string {
  return (
    LANGUAGE_LABELS[lang] ||
    (lang ? lang.charAt(0).toUpperCase() + lang.slice(1) : "JavaScript")
  );
}

/** Rimuove il ragionamento interno del modello (<think>...</think>) così non appare mai in chat. */
function stripThinking(content: string): string {
  if (!content) return content;
  let out = content;
  // Blocchi completi <think>...</think> (case-insensitive, multiline)
  out = out.replace(/<think>[\s\S]*?<\/think>/gi, "");
  out = out.replace(/<thinking>[\s\S]*?<\/thinking>/gi, "");
  // Tag <think> aperto ma mai chiuso (streaming interrotto): taglia da lì in poi
  const openIdx = out.search(/<think>/i);
  if (openIdx !== -1) out = out.slice(0, openIdx);
  const openIdx2 = out.search(/<thinking>/i);
  if (openIdx2 !== -1) out = out.slice(0, openIdx2);
  // Residui tag isolati
  out = out.replace(/<\/?think\s*>/gi, "").replace(/<\/?thinking\s*>/gi, "");
  return out.trimStart();
}

function getProcessingLabel(elapsedSec: number, lang: "it" | "en" = "it"): string {
  if (lang === "en") {
    if (elapsedSec < 5) return "Analyzing code…";
    if (elapsedSec < 12) return "Reasoning about the fix…";
    if (elapsedSec < 25) return "Writing the answer…";
    return "Final touches…";
  }
  if (elapsedSec < 5) return "Analisi del codice in corso…";
  if (elapsedSec < 12) return "Ragionamento sul fix…";
  if (elapsedSec < 25) return "Scrittura della risposta…";
  return "Rifinitura finale…";
}

export default function Chat() {
  const router = useRouter();
  const { user: sessionUser } = useSupabaseSession();
  const [handoffText, setHandoffText] = useState<string | null>(null);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [isSidebarPinned, setIsSidebarPinned] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("semplycode:sidebar-pinned");
      if (saved === "1") {
        setIsSidebarPinned(true);
        setIsSidebarExpanded(true);
      }
    } catch { /* ignore */ }
  }, []);

  const toggleSidebarPin = () => {
    setIsSidebarPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("semplycode:sidebar-pinned", next ? "1" : "0");
      } catch { /* ignore */ }
      if (next) setIsSidebarExpanded(true);
      return next;
    });
  };
  const [code, setCode] = useState("");
  const [detectedLang, setDetectedLang] = useState("javascript");
  const [threads, setThreads] = useState<Record<string, ChatThread>>({});
  const [threadKey, setThreadKey] = useState("first");
  // Le risposte arrivano dopo il render che le ha chieste: leggono da qui lo stato attuale.
  const threadsRef = useRef(threads);
  const runsRef = useRef<Record<string, AbortController>>({});
  const { messages, startedAt: loadingStartedAt, chatId: currentChatId } = threads[threadKey] ?? EMPTY_THREAD;
  const isLoading = loadingStartedAt !== null;

  const patchThread = (key: string, patch: Partial<ChatThread>) => {
    threadsRef.current = {
      ...threadsRef.current,
      [key]: { ...(threadsRef.current[key] ?? EMPTY_THREAD), ...patch },
    };
    setThreads(threadsRef.current);
  };

  const setMessages = (next: Message[]) => patchThread(threadKey, { messages: next });

  /** Nella stessa conversazione una nuova richiesta sostituisce quella in corso. */
  const startRun = (key: string, patch: Partial<ChatThread>) => {
    runsRef.current[key]?.abort();
    const run = new AbortController();
    runsRef.current[key] = run;
    patchThread(key, { ...patch, startedAt: Date.now() });
    return run.signal;
  };

  const clearMessages = () => {
    runsRef.current[threadKey]?.abort();
    patchThread(threadKey, { messages: [], startedAt: null, chatId: null, intro: undefined });
  };

  const setLastAnswer = (key: string, content: string) => {
    const list = threadsRef.current[key]?.messages ?? [];
    if (list[list.length - 1]?.role !== "assistant") return;
    patchThread(key, { messages: [...list.slice(0, -1), { role: "assistant", content, _streamed: true }] });
  };

  const [elapsedSec, setElapsedSec] = useState(0);
  const [chatHistory, setChatHistory] = useState<ChatHistoryItem[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [user, setUser] = useState<UserInfo | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [activeMobilePanel, setActiveMobilePanel] = useState<"editor" | "insights">("editor");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Secondaggio elaborazione: parte quando isLoading diventa true, si azzera alla fine.
  useEffect(() => {
    if (loadingStartedAt === null) return;
    const tick = () => setElapsedSec(Math.floor((Date.now() - loadingStartedAt) / 1000));
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [loadingStartedAt]);

  const [insightsTab, setInsightsTab] = useState<"full" | "files">("full");
  const [showGithubComposer, setShowGithubComposer] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<FileInfo[]>([]);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [analysisType, setAnalysisType] = useState("correction");
  const [errorContext, setErrorContext] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [isGithubLoading, setIsGithubLoading] = useState(false);
  const [isZipLoading, setIsZipLoading] = useState(false);
  const [limitModal, setLimitModal] = useState<LimitModalState | null>(null);
  const [applyModal, setApplyModal] = useState<ApplyModalState | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [confirmDeleteChatId, setConfirmDeleteChatId] = useState<string | null>(null);
  const [renameChat, setRenameChat] = useState<RenameState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const { forceTheme } = useTheme();
  const { language: uiLang } = useLanguage();

  // La chat è sempre scura: lo forza finché è aperta, senza cambiare la
  // preferenza salvata, così il resto del sito resta come l'ha scelto l'utente.
  useEffect(() => {
    forceTheme("dark");
    return () => forceTheme(null);
  }, [forceTheme]);
  const typeLabels = getAnalysisTypeLabels(uiLang);
  const typeDescs = getAnalysisTypeDescriptions(uiLang);
  const t = {
    it: {
      newChat: "Nuova Chat",
      openChats: "Aperte",
      answering: "Risposta in corso",
      newChatA11y: "Nuova chat",
      searchChats: "Cerca chat",
      searchChatsPlaceholder: "Cerca chat...",
      projects: "Progetti",
      recentChats: "Chat recenti",
      withoutProject: "Senza Progetto",
      withoutProjectLower: "Senza progetto",
      pinSidebarOpen: "Fissa sidebar aperta",
      unpinSidebarHover: "Sblocca sidebar (chiudi su hover-out)",
      pinSidebar: "Fissa sidebar",
      unpinSidebar: "Sblocca sidebar",
      newProject: "Nuovo progetto",
      createNewProject: "Crea nuovo progetto",
      projectNamePlaceholder: "Nome progetto...",
      color: "Colore:",
      create: "Crea",
      cancel: "Annulla",
      renameProject: "Rinomina progetto",
      deleteProject: "Elimina progetto",
      deleteProjectConfirm: "Eliminare questo progetto? Le chat associate torneranno in 'Senza progetto'.",
      noChatsInProject: "Nessuna chat in questo progetto",
      moveChatToAnotherProject: "Sposta chat in un altro progetto",
      moveToProject: "Sposta in progetto",
      moveToAProject: "Sposta in un progetto",
      exportChatOrCode: "Esporta chat o codice",
      exportChat: "Esporta chat",
      renameChat: "Rinomina chat",
      deleteChat: "Elimina chat",
      saveName: "Salva nome",
      allChatsInProjects: "Tutte le chat sono organizzate nei progetti",
      noSavedChats: "Nessuna chat salvata",
      loginToSaveHistory: "Accedi per salvare la cronologia delle chat e usare il cassetto delle note.",
      login: "Accedi",
      registerFree: "Registrati gratis",
      dashboard: "Dashboard",
      settings: "Impostazioni",
      switchToLight: "Passa al tema chiaro",
      switchToDark: "Passa al tema scuro",
      changeTheme: "Cambia tema",
      openFiles: "File aperti",
      close: "Chiudi",
      guestBanner: "Da ospite hai circa 6 analisi al giorno.",
      registerPerDay: "Registrati gratis",
      editorPlaceholder: "Scrivi o incolla il codice qui...",
      editorHintTitle: "Incolla il codice al centro",
      editorHintSub: "Appena invii, l'editor si compatta e la chat scorre in fondo con animazione",
      fullAnalysis: "Analisi Completa",
      uploadFilesTab: "Carica File",
      exportChatOrCodeOnly: "Esporta chat o solo codice",
      shareAnalysis: "Condividi analisi",
      saveToNotes: "Salva nel cassetto",
      emptyStateMain: "Incolla il codice nell'editor e l'analisi partirà automaticamente",
      emptyStateSub: "oppure chiedi qui sotto — l'input parte dal centro",
      welcomeTitle: "Cosa controlliamo?",
      welcomeSub: "Scegli una modalità e fai la tua prima domanda sul codice.",
      composerPlaceholder: "Chiedi all'AI qualsiasi cosa sul codice...",
      sendMessage: "Invia messaggio",
      attachFile: "Allega file",
      folderUploadTitle: "Carica una cartella o un intero progetto: i file si aprono come tab in CodeMirror",
      folder: "Cartella",
      import: "Importa",
      suggestions: ["Trova bug", "Ottimizza", "Spiega codice", "Suggerisci fix"],
      composerHint: "Invio con Enter · Shift+Enter per andare a capo · L'AI ha sempre il contesto del codice corrente",
      dropzoneTitle: "Trascina file, cartelle o interi progetti qui",
      dropzoneSub: "L'AI li leggerà e avvierà l'analisi automaticamente — ogni file si apre come tab in CodeMirror",
      chooseFiles: "Scegli file dal computer",
      chooseFolderTitle: "Carica una cartella o un intero progetto",
      chooseFolder: "Scegli cartella / progetto",
      uploadLimits: "file · 100KB ciascuno · cartelle e progetti supportati (node_modules, .git esclusi) · JS, TS, Python, Java, Go, Rust…",
      extractingZip: "Estrazione ZIP…",
      uploadZip: "Carica archivio ZIP",
      importFromGitHub: "Importa da GitHub",
      errorContextLabel: "Messaggio di errore / stack trace",
      errorContextPlaceholder: "Incolla l'errore del terminale o lo stack trace…",
      debugHint: 'Seleziona tipo "Debug errore" e carica il codice per un\u2019analisi mirata.',
      uploadedFiles: "File caricati",
      removeAll: "Rimuovi tutti",
      remove: "Rimuovi",
      analyzingFiles: "Analisi AI in corso sui file caricati…",
      limitReached: "Limite raggiunto",
      limitGuest: "Hai finito i crediti di oggi da ospite. Crea un account gratuito per salvare le chat e continuare.",
      limitPlan: "Hai raggiunto il limite del tuo piano. Fai l\u2019upgrade a Starter o Pro per continuare ad analizzare senza interruzioni.",
      limitGeneric: "Hai raggiunto il limite di utilizzo. Fai l\u2019upgrade per continuare.",
      createFreeAccount: "Crea account gratuito",
      upgrade: "Fai l\u2019upgrade",
      linkCopied: "Link copiato:",
      moveToProjectTitle: "Sposta in Progetto",
      moveChooseProject: "Scegli il progetto in cui organizzare questa chat AI:",
      noProjectOption: "Nessun progetto (Senza progetto)",
      createNewProjectBtn: "Crea Nuovo Progetto",
      exportTitle: "Esporta Chat o Codice",
      exportFormatFor: "Seleziona il formato di esportazione per",
      exportFull: "Esporta l\u2019intera chat (.md)",
      exportFullDesc: "Scarica tutta la conversazione con domande, spiegazioni e blocchi di codice in formato Markdown formattato.",
      exportCodeOnly: "Esporta solo il file con il codice",
      exportCodeDescA: "Riconosce automaticamente il linguaggio (es. ",
      exportCodeDescB: ") e scarica il file con l\u2019estensione esatta.",
      configureExport: "Configura cartella / prefisso nelle impostazioni",
      deleteChatTitle: "Elimina chat",
      deleteChatConfirm: "Sei sicuro di voler eliminare questa chat? L\u2019operazione non può essere annullata.",
      delete: "Elimina",
      exportedChat: "Esportata chat:",
      fileDownloaded: "File scaricato:",
      exportError: "Errore durante l\u2019esportazione. Riprova.",
      currentConversation: "Conversazione Corrente",
      conversation: "Conversazione",
      conversationSemplycode: "Conversazione Semplycode",
      codeAnalysis: "Analisi Codice",
      truncatedCode: "[codice troncato]",
      fileWordOne: "file",
      fileWordMany: "file",
      you: "Tu",
    },
    en: {
      newChat: "New Chat",
      openChats: "Open",
      answering: "Answering",
      newChatA11y: "New chat",
      searchChats: "Search chats",
      searchChatsPlaceholder: "Search chats...",
      projects: "Projects",
      recentChats: "Recent chats",
      withoutProject: "No Project",
      withoutProjectLower: "No project",
      pinSidebarOpen: "Pin sidebar open",
      unpinSidebarHover: "Unpin sidebar (close on hover-out)",
      pinSidebar: "Pin sidebar",
      unpinSidebar: "Unpin sidebar",
      newProject: "New project",
      createNewProject: "Create new project",
      projectNamePlaceholder: "Project name...",
      color: "Color:",
      create: "Create",
      cancel: "Cancel",
      renameProject: "Rename project",
      deleteProject: "Delete project",
      deleteProjectConfirm: "Delete this project? Associated chats will return to 'No project'.",
      noChatsInProject: "No chats in this project",
      moveChatToAnotherProject: "Move chat to another project",
      moveToProject: "Move to project",
      moveToAProject: "Move to a project",
      exportChatOrCode: "Export chat or code",
      exportChat: "Export chat",
      renameChat: "Rename chat",
      deleteChat: "Delete chat",
      saveName: "Save name",
      allChatsInProjects: "All chats are organized into projects",
      noSavedChats: "No saved chats",
      loginToSaveHistory: "Log in to save your chat history and use the notes drawer.",
      login: "Log in",
      registerFree: "Sign up free",
      dashboard: "Dashboard",
      settings: "Settings",
      switchToLight: "Switch to light theme",
      switchToDark: "Switch to dark theme",
      changeTheme: "Change theme",
      openFiles: "Open files",
      close: "Close",
      guestBanner: "As a guest you get about 6 analyses a day.",
      registerPerDay: "Sign up free",
      editorPlaceholder: "Write or paste code here...",
      editorHintTitle: "Paste your code in the center",
      editorHintSub: "Once you send, the editor compacts and the chat scrolls to the bottom with animation",
      fullAnalysis: "Full Analysis",
      uploadFilesTab: "Upload Files",
      exportChatOrCodeOnly: "Export chat or code only",
      shareAnalysis: "Share analysis",
      saveToNotes: "Save to drawer",
      emptyStateMain: "Paste code in the editor and analysis will start automatically",
      emptyStateSub: "or ask below — the input starts from the center",
      welcomeTitle: "What should we check?",
      welcomeSub: "Pick a mode and ask your first question about the code.",
      composerPlaceholder: "Ask the AI anything about the code...",
      sendMessage: "Send message",
      attachFile: "Attach file",
      folderUploadTitle: "Upload a folder or an entire project: files open as tabs in CodeMirror",
      folder: "Folder",
      import: "Import",
      suggestions: ["Find bugs", "Optimize", "Explain code", "Suggest fixes"],
      composerHint: "Send with Enter · Shift+Enter for a new line · The AI always has the current code context",
      dropzoneTitle: "Drag files, folders or entire projects here",
      dropzoneSub: "The AI will read them and start analysis automatically — each file opens as a tab in CodeMirror",
      chooseFiles: "Choose files from your computer",
      chooseFolderTitle: "Upload a folder or an entire project",
      chooseFolder: "Choose folder / project",
      uploadLimits: "files · 100KB each · folders and projects supported (node_modules, .git excluded) · JS, TS, Python, Java, Go, Rust…",
      extractingZip: "Extracting ZIP…",
      uploadZip: "Upload ZIP archive",
      importFromGitHub: "Import from GitHub",
      errorContextLabel: "Error message / stack trace",
      errorContextPlaceholder: "Paste the terminal error or stack trace…",
      debugHint: 'Select the "Debug error" type and upload code for a targeted analysis.',
      uploadedFiles: "Uploaded files",
      removeAll: "Remove all",
      remove: "Remove",
      analyzingFiles: "AI analysis running on uploaded files…",
      limitReached: "Limit reached",
      limitGuest: "You\u2019ve used today\u2019s guest credits. Create a free account to save your chats and keep going.",
      limitPlan: "You\u2019ve reached your plan limit. Upgrade to Starter or Pro to keep analyzing without interruption.",
      limitGeneric: "You\u2019ve reached your usage limit. Upgrade to continue.",
      createFreeAccount: "Create free account",
      upgrade: "Upgrade",
      linkCopied: "Link copied:",
      moveToProjectTitle: "Move to Project",
      moveChooseProject: "Choose the project to organize this AI chat in:",
      noProjectOption: "No project (Unassigned)",
      createNewProjectBtn: "Create New Project",
      exportTitle: "Export Chat or Code",
      exportFormatFor: "Select the export format for",
      exportFull: "Export the entire chat (.md)",
      exportFullDesc: "Download the whole conversation with questions, explanations and code blocks in formatted Markdown.",
      exportCodeOnly: "Export only the code file",
      exportCodeDescA: "Automatically detects the language (e.g. ",
      exportCodeDescB: ") and downloads the file with the exact extension.",
      configureExport: "Configure folder / prefix in settings",
      deleteChatTitle: "Delete chat",
      deleteChatConfirm: "Are you sure you want to delete this chat? This cannot be undone.",
      delete: "Delete",
      exportedChat: "Exported chat:",
      fileDownloaded: "Downloaded file:",
      exportError: "Export failed. Please retry.",
      currentConversation: "Current Conversation",
      conversation: "Conversation",
      conversationSemplycode: "Semplycode Conversation",
      codeAnalysis: "Code Analysis",
      truncatedCode: "[truncated code]",
      fileWordOne: "file",
      fileWordMany: "files",
      you: "You",
    },
  }[uiLang];
  const getLimitText = (code?: string, serverMessage?: string): string => {
    if (code === "GUEST_LIMIT") return t.limitGuest;
    if (code === "PLAN_LIMIT") return serverMessage || t.limitPlan;
    if (uiLang === "en") return t.limitGeneric;
    return serverMessage || t.limitGeneric;
  };
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<{ scrollToLine: (line: number) => void; getLineCount: () => number }>(null);

  // Progetti & Esportazione
  const [projects, setProjects] = useState<ChatProject[]>([]);
  const [chatProjectMap, setChatProjectMap] = useState<Record<string, string>>({});
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectColor, setNewProjectColor] = useState("emerald");
  const [renameProjectId, setRenameProjectId] = useState<string | null>(null);
  const [renameProjectTitle, setRenameProjectTitle] = useState("");
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({ unassigned: true });
  const [activeProjectFilter, setActiveProjectFilter] = useState<string | null>(null);
  const [moveChatTarget, setMoveChatTarget] = useState<{ chatId: string; currentProjId?: string } | null>(null);
  const [exportMenuChatId, setExportMenuChatId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    const projs = loadProjectsFromStorage();
    const map = loadChatProjectMap();
    setProjects(projs);
    setChatProjectMap(map);
    const expanded: Record<string, boolean> = { unassigned: true };
    projs.forEach((p) => {
      expanded[p.id] = true;
    });
    setExpandedFolders(expanded);
  }, []);

  const handleCreateProject = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newProjectName.trim()) return;
    const created = createProject(newProjectName.trim(), newProjectColor);
    const updated = loadProjectsFromStorage();
    setProjects(updated);
    setExpandedFolders((prev) => ({ ...prev, [created.id]: true }));
    setNewProjectName("");
    setIsCreatingProject(false);
  };

  const handleDeleteProject = (e: ReactMouseEvent, projectId: string) => {
    e.stopPropagation();
    if (!confirm(t.deleteProjectConfirm)) return;
    deleteProject(projectId);
    setProjects(loadProjectsFromStorage());
    setChatProjectMap(loadChatProjectMap());
    if (activeProjectFilter === projectId) setActiveProjectFilter(null);
  };

  const handleRenameProject = (e: React.FormEvent, projectId: string) => {
    e.preventDefault();
    if (!renameProjectTitle.trim()) {
      setRenameProjectId(null);
      return;
    }
    renameProject(projectId, renameProjectTitle.trim());
    setProjects(loadProjectsFromStorage());
    setRenameProjectId(null);
  };

  const handleAssignChatToProject = (chatId: string, projectId: string | null) => {
    assignChatToProject(chatId, projectId);
    setChatProjectMap(loadChatProjectMap());
    setMoveChatTarget(null);
  };

  const handleExportChat = async (chat: ChatHistoryItem, mode: "full" | "code") => {
    try {
      const chatMessages =
        chat._id === currentChatId && messages.length > 0
          ? messages
          : chat.messages || [];
      const chatTitle = chat.title || t.conversationSemplycode;

      if (mode === "full") {
        await exportChatAsMarkdown(chatTitle, chatMessages);
        setExportNotice(`${t.exportedChat} ${chatTitle}.md`);
      } else {
        const activeCode =
          chat._id === currentChatId ? activeFile?.content ?? code : undefined;
        const res = await exportCodeOnly(
          chatTitle,
          chatMessages,
          activeCode,
          chat.language || detectedLang
        );
        setExportNotice(`${t.fileDownloaded} ${res.filename} (${res.language})`);
      }
      setTimeout(() => setExportNotice(null), 3500);
    } catch (err) {
      console.error("Export error:", err);
      setExportNotice(t.exportError);
      setTimeout(() => setExportNotice(null), 3500);
    } finally {
      setExportMenuChatId(null);
    }
  };

  useEffect(() => {
    if (sessionUser) {
      setUser({
        id: sessionUser.id,
        firstName: sessionUser.user_metadata?.full_name?.split(" ")[0] || "",
        lastName: sessionUser.user_metadata?.full_name?.split(" ").slice(1).join(" ") || "",
        email: sessionUser.email || "",
        image: sessionUser.user_metadata?.avatar_url || sessionUser.user_metadata?.picture || null,
      });
    } else {
      setUser(null);
    }
  }, [sessionUser]);

  useEffect(() => {
    if (user?.email) {
      loadChatHistory();
    }
  }, [user]);

  // Tour guidato solo al primo accesso all'editor (flag una-tantum).
  useEffect(() => {
    try {
      const shown = localStorage.getItem(ONBOARDING_KEY);
      if (!shown) setShowOnboarding(true);
    } catch { /* storage non disponibile: non mostrare */ }
  }, []);

  // Applica un suggerimento con merge intelligente: mai wipe del resto del file.
  // I frammenti AI vengono patchati sul blocco omonimo; solo i file completi
  // sostituiscono 1:1. Se non ci sono file caricati, vale lo stesso sull'editor singolo.
  const applySuggestionToActiveFile = (suggested: string) => {
    if (!suggested || !suggested.trim()) return;
    if (uploadedFiles.length > 0) {
      const idx = Math.min(Math.max(activeFileIndex, 0), uploadedFiles.length - 1);
      const current = uploadedFiles[idx]?.content ?? "";
      const result = mergeSuggestion(current, suggested);
      // Se è solo un frammento senza ancoraggio, NON cancellare: apri la modale
      // così l'utente decide (il previewApply sotto fa lo stesso).
      if (!result.safe) {
        setApplyModal({
          oldCode: current,
          newCode: suggested,
          fileIndex: idx,
          filePath: uploadedFiles[idx]?.path ?? uploadedFiles[idx]?.name,
        });
        return;
      }
      const finalCode = result.merged;
      const updated = uploadedFiles.map((f, i) =>
        i === idx ? { ...f, content: finalCode } : f,
      );
      setUploadedFiles(updated);
      setCode(buildCombinedCodeFromFiles(updated));
      setDetectedLang(updated[idx]?.language || detectLanguage(finalCode));
      performAutoAnalysisRef.current?.(finalCode, updated[idx]?.language);
    } else {
      const result = mergeSuggestion(code, suggested);
      if (!result.safe) {
        setApplyModal({ oldCode: code, newCode: suggested, fileIndex: null });
        return;
      }
      const finalCode = result.merged;
      setCode(finalCode);
      setDetectedLang(detectLanguage(finalCode));
      performAutoAnalysisRef.current?.(finalCode);
    }
  };

  const applySuggestionToActiveFileRef = useRef(applySuggestionToActiveFile);
  useEffect(() => {
    applySuggestionToActiveFileRef.current = applySuggestionToActiveFile;
  });

  useEffect(() => {
    const onPreview = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const suggested: string | undefined = detail.code;
      if (!suggested || !suggested.trim()) return;
      // oldCode = contenuto del file attivo, NON il combined: evita diff sballati
      // e rende chiaro cosa verrà sostituito.
      const hasFiles = uploadedFiles.length > 0;
      const idx = hasFiles
        ? Math.min(Math.max(activeFileIndex, 0), uploadedFiles.length - 1)
        : null;
      const currentActive = hasFiles
        ? (uploadedFiles[idx as number]?.content ?? code)
        : code;
      setApplyModal({
        oldCode: currentActive,
        newCode: suggested,
        fileIndex: idx,
        filePath: idx !== null ? (uploadedFiles[idx]?.path ?? uploadedFiles[idx]?.name) : undefined,
      });
    };
    const onApply = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const suggested: string | undefined = detail.code;
      if (!suggested || !suggested.trim()) return;
      applySuggestionToActiveFileRef.current?.(suggested);
    };
    window.addEventListener("semplycode:previewApply", onPreview);
    window.addEventListener("semplycode:applySuggestion", onApply);
    return () => {
      window.removeEventListener("semplycode:previewApply", onPreview);
      window.removeEventListener("semplycode:applySuggestion", onApply);
    };
  }, [code, uploadedFiles, activeFileIndex]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get("code") || params.get("c");
      if (urlCode) {
        setCode(urlCode);
        setDetectedLang(detectLanguage(urlCode));
        return;
      }

      const draft = JSON.parse(
        localStorage.getItem("semplycode:draft:v1") || "null",
      );
      if (draft?.code) {
        setCode(draft.code);
        setDetectedLang(draft.language || "javascript");
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
        if (isSidebarExpanded) setIsSidebarExpanded(false);
        if (isProfileOpen) setIsProfileOpen(false);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isMobileSidebarOpen, isSidebarExpanded, isProfileOpen, activeMobilePanel]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key === "Enter") {
        e.preventDefault();
        if (code.trim()) performAutoAnalysisRef.current?.(code, undefined, uploadedFiles);
      }
      if (isMod && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        try {
          localStorage.setItem(
            "semplycode:draft:v1",
            JSON.stringify({
              code,
              language: detectedLang,
              savedAt: Date.now(),
            }),
          );
        } catch {
          // niente da mostrare: la bozza viene salvata localmente
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [code, detectedLang]);

  const loadChatHistory = async () => {
    if (!user?.email) return;
    setIsHistoryLoading(true);
    try {
      const res = await fetch("/api/chat/history");
      const data: { chats?: Array<ChatHistoryItem & { id?: string }> } = await res.json();
      if (data.chats) {
        const normalized = data.chats
          .filter(Boolean)
          .map((c) => ({ ...c, _id: c._id || c.id || "" }));
        setChatHistory(normalized);
      }
    } catch (err) {
      console.error("Failed to load history:", err);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  /** Passa a un'altra conversazione: quella che lasci tiene il suo codice e la sua risposta in corso. */
  const openThread = (key: string, language = "javascript") => {
    if (key === threadKey) return;
    debouncedRef.current.cancel();
    patchThread(threadKey, {
      editor: { code, files: uploadedFiles, fileIndex: activeFileIndex, language: detectedLang },
    });
    const editor = threadsRef.current[key]?.editor;
    setCode(editor?.code ?? "");
    setUploadedFiles(editor?.files ?? []);
    setActiveFileIndex(editor?.fileIndex ?? 0);
    setDetectedLang(editor?.language ?? language);
    setHighlightedLine(null);
    setThreadKey(key);
  };

  const findThreadKey = (chatId: string) =>
    Object.keys(threadsRef.current).find((key) => threadsRef.current[key].chatId === chatId);

  const loadChat = (chat: ChatHistoryItem) => {
    let key = findThreadKey(chat._id);
    if (!key) {
      key = crypto.randomUUID();
      patchThread(key, { messages: chat.messages || [], chatId: chat._id });
    }
    openThread(key, chat.language);
  };

  // Conversazioni lasciate a metà che la cronologia non mostra ancora: senza elenco non ci si torna.
  const unsavedThreads = Object.entries(threads).filter(
    ([key, th]) => key !== threadKey && !th.chatId && th.messages.length > 0,
  );
  const openThreadsList = unsavedThreads.length > 0 && (
    <div className="space-y-1.5 pb-1.5">
      <span className="block px-1 text-xs font-semibold text-ink-2">{t.openChats}</span>
      {unsavedThreads.map(([key, th]) => (
        <button
          key={key}
          type="button"
          onClick={() => openThread(key)}
          className="w-full flex items-center gap-2 p-2.5 rounded-xl text-left text-[13px] font-medium text-ink-2 hover:bg-raised hover:text-ink transition-colors"
        >
          {th.startedAt !== null && <RunningIcon label={t.answering} />}
          <span className="truncate">
            {(th.intro ?? th.messages.find((m) => m.role === "user"))?.content.slice(0, 60) || t.newChat}
          </span>
        </button>
      ))}
    </div>
  );
  const isChatRunning = (chatId: string) =>
    Object.values(threads).some((th) => th.chatId === chatId && th.startedAt !== null);

  const saveThread = async (
    key: string,
    toSave: Message[],
    extra: { language: string; title?: string; generateTitleFrom?: string },
  ) => {
    const { chatId, intro } = threadsRef.current[key] ?? EMPTY_THREAD;
    const first = toSave[0]?.content;
    try {
      const res = await fetch("/api/chat/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId, messages: intro ? [intro, ...toSave] : toSave, ...extra }),
      });
      const data: { chat?: { _id?: string; id?: string } } = await res.json();
      const savedId = data.chat?._id || data.chat?.id;
      // Se intanto è partita una nuova analisi, il salvataggio riguarda la chat precedente.
      if (savedId && threadsRef.current[key]?.messages[0]?.content === first) {
        patchThread(key, { chatId: savedId });
      }
      loadChatHistory();
    } catch (err) {
      console.error("Auto-save failed:", err);
    }
  };

  const deleteChat = async (e: ReactMouseEvent, chatId: string) => {
    e.stopPropagation();
    setConfirmDeleteChatId(chatId);
  };

  const confirmDeleteChat = async () => {
    const chatId = confirmDeleteChatId;
    if (!user?.email || !chatId) return;
    setConfirmDeleteChatId(null);
    try {
      await fetch(`/api/chat/history?chatId=${chatId}`, {
        method: "DELETE",
      });
      const key = findThreadKey(chatId);
      if (key) {
        runsRef.current[key]?.abort();
        if (key === threadKey) startNewChat();
        const { [key]: _deleted, ...rest } = threadsRef.current;
        threadsRef.current = rest;
        setThreads(rest);
      }
      loadChatHistory();
    } catch (err) {
      console.error("Failed to delete chat:", err);
    }
  };

  const submitRenameChat = async () => {
    if (!renameChat || !user?.email) return;
    const { chatId, title } = renameChat;
    const trimmed = title.trim();
    if (!trimmed) {
      setRenameChat(null);
      return;
    }
    setRenameChat(null);
    try {
      const current = chatHistory.find((c) => c._id === chatId);
      await fetch("/api/chat/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId,
          title: trimmed,
          messages: current?.messages?.length
            ? current.messages
            : [{ role: "user", content: trimmed }],
          language: current?.language || "javascript",
        }),
      });
      loadChatHistory();
    } catch (err) {
      console.error("Failed to rename chat:", err);
    }
  };

  const regenerateMessage = (index: number) => {
    const aiMessage = messages[index];
    if (!aiMessage || aiMessage.role !== "assistant") return;

    const previousUserMessages = messages
      .slice(0, index)
      .filter((m) => m.role === "user");
    const lastUserMessage = previousUserMessages[previousUserMessages.length - 1];

    if (lastUserMessage) {
      const withoutAi = messages.filter((_, i) => i !== index);
      setMessages(withoutAi);
      sendChatMessage(lastUserMessage.content);
    } else {
      performAutoAnalysis(code, undefined, uploadedFiles);
    }
  };

  const startNewChat = () => openThread(crypto.randomUUID());

  const handleLogout = async () => {
    setUser(null);
    setIsProfileOpen(false);
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  const detectLanguage = (codeSnippet: string): string => {
    const trimmed = codeSnippet.trim();
    if (!trimmed) return "javascript";

    if (/fun\s+\w+\s*\(|val\s+\w+\s*:|var\s+\w+\s*:/.test(trimmed))
      return "kotlin";

    if (
      /:\s*(string|number|boolean|any|void|never|unknown)\s*[=;)]/i.test(
        trimmed,
      ) ||
      /interface\s+\w+/.test(trimmed) ||
      /\bimport\s+type\s+/.test(trimmed) ||
      (/<\w+>/.test(trimmed) && /(?<!:):\s*\w+/.test(trimmed))
    )
      return "typescript";

    if (/^\s*[{\[]/.test(trimmed) && /[}\]]\s*$/.test(trimmed)) {
      try {
        JSON.parse(trimmed);
        return "json";
      } catch { }
    }

    if (
      /\bfn\s+\w+\s*\(|\bpub\s+fn\b|\blet\s+mut\b|\buse\s+std::|impl\s+\w+/.test(
        trimmed,
      )
    )
      return "rust";

    if (/^\s*<\?xml|<\w+:\w+\s+/.test(trimmed)) return "xml";
    if (/^\s*<\/?[a-zA-Z]+[^>]*>/.test(trimmed)) return "markup";

    if (/^\s*#!/.test(trimmed) && /bash|sh|env/.test(trimmed)) return "shell";

    if (
      /\bpackage\s+\w+;|System\.out\.println\(|public\s+static\s+void\s+main/.test(
        trimmed,
      )
    )
      return "java";
    if (
      /#include\s*<(iostream|vector|string|map|algorithm|bits\/)|std::|template\s*<|using\s+namespace\s+\w+;/.test(
        trimmed,
      )
    )
      return "cpp";
    if (
      /#include\s*<[a-z0-9]+\.h>|printf\s*\(|scanf\s*\(|int\s+main\s*\(/.test(
        trimmed,
      )
    )
      return "c";
    if (
      /using\s+System;|namespace\s+\w+;|Console\.WriteLine\(|public\s+class\s+/i.test(
        trimmed,
      )
    )
      return "csharp";
    if (/func\s+\w+\s*\(|fmt\.|:=|import\s+"/.test(trimmed)) return "go";

    if (
      /\bimport\s+[^;\n]*?\s+from\s+['"]|\brequire\s*\(|\bconst\b|\blet\b|\bvar\s+\w+|=>|\.then\(|async\s+function|\bswitch\s*\(|\bclass\s+\w+\s*\{/.test(
        trimmed,
      )
    )
      return "javascript";

    if (
      /\bdef\s+\w+\s*\([^)]*\)\s*:|\bclass\s+\w+\s*:|\bfrom\s+\w+\s+import|(?<!@)\bimport\s+\w+(?!\s*\()|print\s*\(/.test(
        trimmed,
      )
    )
      return "python";

    if (
      /SELECT\s+.*FROM|INSERT\s+INTO|UPDATE\s+\w+|DELETE\s+FROM|CREATE\s+TABLE/i.test(
        trimmed,
      )
    )
      return "sql";

    if (/\bBEGIN\b.*\bEND\b|\bsub\s+\w+\b|\buse\s+strict;/.test(trimmed))
      return "perl";

    if (
      /^\s*<\?php|\$\w+\s*=/.test(trimmed) ||
      (/function\s+\w+\s*\(.*\)\s*{/.test(trimmed) && /\$\w+/.test(trimmed))
    )
      return "php";

    if (
      /\bdef\s+\w+[\s(][\s\S]*\bend\b|require\s+['"]|attr_(accessor|reader|writer)|puts\s+/.test(
        trimmed,
      )
    )
      return "ruby";

    if (
      /\bfunction\s+\w+\s*\(|\blocal\s+\w+\s*=/.test(trimmed) &&
      /then|do|end/.test(trimmed)
    )
      return "lua";

    if (
      /\bprogram\s+\w+;|begin\s+end\.|\bvar\s+\w+\s*:|:\s*integer\b/i.test(
        trimmed,
      )
    )
      return "pascal";
    if (/^\s*PROGRAM\s+|REAL\s+|INTEGER\s+|END\s+PROGRAM/i.test(trimmed))
      return "fortran";
    if (/^\s*IDENTIFICATION\s+DIVISION\b|DISPLAY\s+|ACCEPT\s+/i.test(trimmed))
      return "cobol";

    if (
      /[.#][\w-]+\s*\{|@media|@keyframes|@import|@font-face|:\s*[^;}]+;/.test(
        trimmed,
      )
    )
      return "css";

    if (/^\s*---\s*\n|^#\s+\w+/.test(trimmed)) return "markdown";

    return "javascript";
  };

  const applyFilesToEditor = (fileData: FileInfo[], { autoAnalyze = true }: { autoAnalyze?: boolean } = {}) => {
    if (!fileData?.length) return;

    const combined = buildCombinedCodeFromFiles(fileData);
    const lang =
      fileData.length === 1
        ? fileData[0].language
        : detectLanguage(combined);

    setUploadedFiles(fileData);
    setActiveFileIndex(0);
    setCode(combined);
    setDetectedLang(lang);
    clearMessages();
    setInsightsTab("full");

    if (autoAnalyze && fileData.some((f) => f.content.trim().length > 5)) {
      performAutoAnalysisRef.current?.(combined, fileData[0].language, fileData);
    }
  };

  const handleCodeFiles = (incomingFiles: File[]) => {
    const seen = new Set(uploadedFiles.map((f) => f.path ?? f.name));
    const validFiles: { file: File; displayPath: string }[] = [];

    // Ordina per percorso così le cartelle entrano con struttura stabile e i tab restano ordinati
    const sorted = [...incomingFiles].sort((a, b) => getDisplayPath(a).localeCompare(getDisplayPath(b)));

    for (const file of sorted) {
      if (uploadedFiles.length + validFiles.length >= MAX_UPLOAD_FILES) break;

      const displayPath = getDisplayPath(file);
      if (shouldIgnorePath(displayPath)) continue;
      if (!isAllowedCodeFile(displayPath)) continue;
      if (file.size > MAX_UPLOAD_FILE_SIZE) continue;
      if (seen.has(displayPath)) continue;
      seen.add(displayPath);

      validFiles.push({ file, displayPath });
    }

    if (validFiles.length === 0) return;

    Promise.all<FileInfo>(
      validFiles.map(
        ({ file, displayPath }) =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e: ProgressEvent<FileReader>) => {
              resolve({
                name: getBasename(displayPath),
                path: displayPath,
                content: String(e.target?.result ?? ""),
                language: detectLanguageFromFilename(displayPath),
              });
            };
            reader.onerror = () =>
              reject(new Error(`Lettura fallita: ${displayPath}`));
            reader.readAsText(file);
          }),
      ),
    )
      .then((fileData) => {
        const merged = [...uploadedFiles, ...fileData]
          .sort((a, b) => (a.path ?? a.name).localeCompare(b.path ?? b.name))
          .slice(0, MAX_UPLOAD_FILES);
        applyFilesToEditor(merged, { autoAnalyze: true });
      })
      .catch((err) => {
        console.error(err);
      });
  };

  /** Drop che supporta anche cartelle / interi progetti trascinati nell'editor. */
  const handleDropFiles = async (dt: DataTransfer) => {
    try {
      const files = await collectFilesFromDataTransfer(dt);
      if (files.length > 0) handleCodeFiles(files);
    } catch (e) {
      console.error("Drop cartella fallito:", e);
      handleCodeFiles(Array.from(dt.files || []));
    }
  };

  const removeUploadedFile = (index: number) => {
    const next = uploadedFiles.filter((_, i) => i !== index);
    if (next.length === 0) {
      setUploadedFiles([]);
      setActiveFileIndex(0);
      setCode("");
      clearMessages();
      return;
    }
    setActiveFileIndex(Math.min(activeFileIndex, next.length - 1));
    applyFilesToEditor(next, { autoAnalyze: true });
  };

  const clearUploadedFiles = () => {
    setUploadedFiles([]);
    setActiveFileIndex(0);
    setCode("");
    clearMessages();
  };

  // La risposta dell'agente entra nella chat come ogni altra e si salva con lei.
  const addAgentReply = async (agentName: string, instruction: string, reply: string) => {
    setHandoffText(null);
    const next: Message[] = [
      ...messages,
      { role: "user", content: `${agentName} (AgentCloud): ${instruction}` },
      { role: "assistant", content: reply, _streamed: true },
    ];
    setMessages(next);
    await saveThread(threadKey, next, { language: detectedLang });
  };

  const saveToNotes = async (explanationOverride?: string) => {
    if (!user?.email) {
      router.push(`/login?callbackUrl=/chat`);
      return;
    }
    const explanation =
      explanationOverride !== undefined
        ? explanationOverride
        : ([...messages].reverse().find((m) => m.role === "assistant")?.content || "");
    if (!explanation) {
      return;
    }
    const snippetCode = activeFile?.content ?? code;
    if (!snippetCode.trim()) {
      return;
    }
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          snippet_code: snippetCode,
          explanation,
          language: activeFile?.language || detectedLang,
          source_type: "webapp",
          source_ref: currentChatId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Errore salvataggio");
      // Categorizzazione asincrona (non blocca la UX)
      fetch(`/api/notes/${data.note.id}/categorize`, { method: "POST" }).catch(() => { });
    } catch (error) {
      console.error("Impossibile salvare la nota.", error);
    }
  };

  const exportAnalysisReport = () => {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (!last?.content) {
      return;
    }
    const md = `# Report Semplycode\n\n**${uiLang === "en" ? "Language" : "Linguaggio"}:** ${getLanguageLabel(detectedLang)}\n**${uiLang === "en" ? "Type" : "Tipo"}:** ${typeLabels[analysisType] || analysisType}\n**${uiLang === "en" ? "Date" : "Data"}:** ${new Date().toLocaleString(uiLang === "en" ? "en-US" : "it-IT")}\n\n---\n\n${last.content}`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `semplycode-report-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const shareAnalysis = async () => {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (!last?.content) {
      return;
    }
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: {
            title: `${uiLang === "en" ? "Analysis" : "Analisi"} ${getLanguageLabel(detectedLang)}`,
            language: detectedLang,
            analysis: last.content,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setShareUrl(data.url);
      await navigator.clipboard.writeText(data.url);
    } catch {
      console.error("Impossibile creare il link di condivisione.");
    }
  };

  const importFromGitHub = async () => {
    if (!githubUrl.trim()) return;
    setIsGithubLoading(true);
    try {
      const res = await fetch("/api/github/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: githubUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applyFilesToEditor(
        [
          {
            name: data.name,
            content: data.content,
            language: detectLanguageFromFilename(data.name),
          },
        ],
        { autoAnalyze: true },
      );
      setGithubUrl("");
    } catch (e) {
      console.error("Errore import GitHub.", e);
    } finally {
      setIsGithubLoading(false);
    }
  };

  const handleZipUpload = async (file: File) => {
    if (!file) return;
    setIsZipLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/files/extract-zip", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applyFilesToEditor(data.files, { autoAnalyze: true });
      setInsightsTab("full");
    } catch (e) {
      console.error("Errore lettura ZIP.", e);
    } finally {
      setIsZipLoading(false);
    }
  };

  /** Con `sourceFiles` analizza tutti i file; senza, solo `inputCode` (es. dopo una modifica a un file, per non rimandarli tutti). */
  const performAutoAnalysis = async (
    inputCode: string,
    langOverride?: string,
    sourceFiles: FileInfo[] = [],
  ) => {
    const multiFile = sourceFiles.length > 1;
    const currentCode = sourceFiles.length === 1 ? sourceFiles[0].content : inputCode;
    if (!currentCode || !currentCode.trim() || currentCode.length < 5) return;

    const key = threadKey;
    const lang = langOverride || detectedLang;
    // Ogni analisi è una chat nuova nella cronologia: non sovrascrive quella aperta.
    const signal = startRun(key, {
      messages: [{ role: "assistant", content: "" }],
      chatId: null,
      intro: {
        role: "user",
        content: currentCode.slice(0, 500) + (currentCode.length > 500 ? `...${t.truncatedCode}` : ""),
      },
    });

    const lineCount = currentCode.split("\n").length;
    const needsLineRefs = lineCount > 50;
    const en = uiLang === "en";
    const errorNote =
      errorContext.trim() && (analysisType === "debug" || errorContext.trim())
        ? en
          ? `\n\nUser error message / stack trace:\n\`\`\`\n${errorContext.trim()}\n\`\`\``
          : `\n\nMessaggio / stack trace dell'utente:\n\`\`\`\n${errorContext.trim()}\n\`\`\``
        : "";

    const systemPrompt =
      buildAnalysisSystemPrompt({
        analysisType,
        lang,
        needsLineRefs,
        hasErrorContext: Boolean(errorContext.trim()),
      }) +
      "\nNon mostrare mai il tuo ragionamento interno e non usare tag <think>: restituisci solo la risposta finale.";

    let accumulatedContent = "";

    postChatStream(
        [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: multiFile
              ? buildFilesPrompt(sourceFiles, en) + errorNote
              : en
              ? `Analyze this ${lang} code (${lineCount} lines):${errorNote}\n\n\`\`\`${lang}\n${currentCode}\n\`\`\``
              : `Analizza questo codice ${lang} (${lineCount} righe):${errorNote}\n\n\`\`\`${lang}\n${currentCode}\n\`\`\``,
          },
        ],
        (chunk) => {
          accumulatedContent += chunk;
          setLastAnswer(key, stripThinking(accumulatedContent));
        },
        (fullContent) => {
          const cleaned = stripThinking(fullContent);
          setLastAnswer(key, cleaned);
          patchThread(key, { startedAt: null });
          window.dispatchEvent(new Event("semplycode:stats:refresh"));

          if (user?.email) {
            saveThread(key, [{ role: "assistant", content: cleaned }], {
              title: multiFile
                ? sourceFiles.map((f) => f.name).join(", ").slice(0, 80)
                : currentCode.slice(0, 40) + (currentCode.length > 40 ? "..." : ""),
              language: lang,
            });
          }
        },
        (error, code) => showRunError(key, error, code),
        { signal },
      );
  };

  const showRunError = (key: string, error: string, code?: string) => {
    const isLimit = code === "GUEST_LIMIT" || code === "PLAN_LIMIT" || /esaurito|limite|piano|upgrade|token mensili|token giornalieri/i.test(error);
    const message = isLimit ? getLimitText(code, error) : error;
    if (isLimit) setLimitModal({ message, code });
    const list = threadsRef.current[key]?.messages ?? [];
    if (!list[list.length - 1]?.content) setLastAnswer(key, `**${message}**`);
    patchThread(key, { startedAt: null });
  };

  const sendChatMessage = async (userMessage: string) => {
    if (!userMessage.trim() || isLoading) return;

    const key = threadKey;
    const language = detectedLang;
    const isFirstMessageInNewChat = !currentChatId && messages.length === 0;
    const updatedMessages: Message[] = [...messages, { role: "user", content: userMessage.trim() }];
    const signal = startRun(key, { messages: [...updatedMessages, { role: "assistant", content: "" }] });
    setChatInput("");

    let accumulatedContent = "";
    const currentCode = activeFile?.content ?? code;
    const systemPrompt = `Sei un esperto Code Reviewer italiano. Rispondi sempre nella stessa lingua del messaggio dell'utente (italiano o inglese), in modo chiaro e utile. ${REVIEWER_DEPTH_RULES} Non mostrare mai il tuo ragionamento interno e non usare tag <think>: restituisci solo la risposta finale. Il codice corrente è:\n\n\`\`\`${activeFile?.language || detectedLang}\n${currentCode}\n\`\`\`${errorContext.trim() ? `\n\nContesto errore:\n${errorContext.trim()}` : ""}`;

    postChatStream(
      [{ role: "system", content: systemPrompt }, ...updatedMessages],
      (chunk) => {
        accumulatedContent += chunk;
        setLastAnswer(key, stripThinking(accumulatedContent));
      },
      (fullContent) => {
        const cleaned = stripThinking(fullContent);
        setLastAnswer(key, cleaned);
        patchThread(key, { startedAt: null });
        window.dispatchEvent(new Event("semplycode:stats:refresh"));

        if (user?.email) {
          saveThread(key, [...updatedMessages, { role: "assistant", content: cleaned, _streamed: true }], {
            language,
            ...(isFirstMessageInNewChat && { generateTitleFrom: userMessage.trim() }),
          });
        }
      },
      (error, code) => showRunError(key, error, code),
      { signal },
    );
  };

  const performAutoAnalysisRef = useRef(performAutoAnalysis);
  useEffect(() => {
    performAutoAnalysisRef.current = performAutoAnalysis;
  }, [performAutoAnalysis]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  /** Sticky follow: una volta che l'utente scrolla in alto durante lo streaming,
   *  resta disattivato finché non torna in fondo. Evita lo "yank" che impediva
   *  di leggere i messaggi sopra. */
  const stickRef = useRef(true);
  const rafRef = useRef<number>(0);
  const lastMsgLenRef = useRef(0);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const handleScroll = () => {
      const threshold = 200;
      const near = container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
      stickRef.current = near;
      setIsNearBottom(near);
    };
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToBottom = (smooth = false) => {
    const container = messagesContainerRef.current;
    if (!container) return;
    if (smooth) {
      try {
        container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
      } catch {
        container.scrollTop = container.scrollHeight;
      }
    } else {
      container.scrollTop = container.scrollHeight;
    }
  };

  useEffect(() => {
    if (!stickRef.current) return;
    // Durante lo streaming scroll istantaneo via rAF (niente code di animazioni
    // smooth che bloccavano lo scroll verso l'alto). Smooth solo a fine risposta.
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!stickRef.current) return;
      scrollToBottom(!isLoading);
    });
    return () => cancelAnimationFrame(rafRef.current);
  }, [messages, isLoading]);

  // All'invio di un nuovo messaggio utente, riattiva il follow e vai in fondo.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (last?.role === "user" && messages.length !== lastMsgLenRef.current) {
      lastMsgLenRef.current = messages.length;
      stickRef.current = true;
      setIsNearBottom(true);
      requestAnimationFrame(() => scrollToBottom(false));
    } else {
      lastMsgLenRef.current = messages.length;
    }
  }, [messages]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("import") !== "true") return;

      const raw = localStorage.getItem("semplycode:imported-files");
      if (!raw) return;

      const imported = JSON.parse(raw);
      if (!Array.isArray(imported) || imported.length === 0) return;

      applyFilesToEditor(imported, { autoAnalyze: true });
      localStorage.removeItem("semplycode:imported-files");
      window.history.replaceState({}, "", "/chat");
    } catch (e) {
      console.error("Import files failed:", e);
    }
  }, []);

  const debouncedRef = useRef(
    debounce((nextCode: string) => {
      if (performAutoAnalysisRef.current)
        performAutoAnalysisRef.current(nextCode);
    }, 1200),
  );

  const autosaveRef = useRef(
    debounce((nextCode: string, lang: string) => {
      try {
        localStorage.setItem(
          "semplycode:draft:v1",
          JSON.stringify({
            code: nextCode,
            language: lang,
            savedAt: Date.now(),
          }),
        );
      } catch { }
    }, 1500),
  );

  useEffect(() => {
    return () => debouncedRef.current?.cancel();
  }, []);

  const handleCodeChange = (newCode: string) => {
    if (uploadedFiles.length > 0) {
      const updated = uploadedFiles.map((f, i) =>
        i === activeFileIndex ? { ...f, content: newCode } : f,
      );
      setUploadedFiles(updated);
      setCode(buildCombinedCodeFromFiles(updated));
      setDetectedLang(updated[activeFileIndex]?.language || detectLanguage(newCode));

      if (!newCode.trim()) {
        debouncedRef.current.cancel();
        clearMessages();
        return;
      }
      if (newCode.trim().length > 5) {
        debouncedRef.current(newCode);
      }
      autosaveRef.current(newCode, detectLanguage(newCode));
      return;
    }

    setCode(newCode);
    setDetectedLang(detectLanguage(newCode));
    if (uploadedFiles.length > 0) setUploadedFiles([]);

    if (!newCode.trim()) {
      debouncedRef.current.cancel();
      clearMessages();
      return;
    }

    if (newCode.trim().length > 5) {
      debouncedRef.current(newCode);
    }

    autosaveRef.current(newCode, detectLanguage(newCode));
  };

  const selectFileTab = (index: number) => {
    if (index < 0 || index >= uploadedFiles.length) return;
    setActiveFileIndex(index);
    setDetectedLang(uploadedFiles[index].language);
    setHighlightedLine(null);
  };

  const handleLineClick = (lineNumber: number) => {
    setHighlightedLine(lineNumber);

    const lineCount = (activeFile?.content ?? code).split("\n").length;
    if (lineNumber > 0 && lineNumber <= lineCount) {
      // Su mobile mostriamo sempre il tab editor quando si clicca una riga
      if (!isDesktop && activeMobilePanel !== "editor") setActiveMobilePanel("editor");

      editorRef.current?.scrollToLine(lineNumber);

      // Evidenziazione visiva (fallback sul DOM se il ref non è ancora pronto)
      setTimeout(() => {
        const editorElement = document.querySelector(".cm-editor");
        if (editorElement) {
          const lines = editorElement.querySelectorAll(".cm-line");
          if (lines[lineNumber - 1]) {
            lines[lineNumber - 1].classList.add("line-highlight");
          }
        }
      }, 50);
    }

    setTimeout(() => {
      setHighlightedLine(null);
      const editorElement = document.querySelector(".cm-editor");
      if (editorElement) {
        const highlighted = editorElement.querySelectorAll(".line-highlight");
        highlighted.forEach((el) => el.classList.remove("line-highlight"));
      }
    }, 3000);
  };

  const SIDEBAR_WIDTH = 280;
  const SIDEBAR_COLLAPSED = 68;
  const showSidebarLabels =
    isSidebarPinned || isSidebarExpanded || (!isDesktop && isMobileSidebarOpen);
  const labelReveal = showSidebarLabels
    ? "opacity-100 max-w-[180px] delay-100"
    : "opacity-0 max-w-0 delay-0";

  const activeFile = uploadedFiles[activeFileIndex] ?? null;

  return (
    <div className="chat-shell flex h-screen supports-[height:100dvh]:h-[100dvh] bg-page text-ink-2 overflow-hidden font-sans">
      <AnimatePresence>
        {isDesktop && isSidebarExpanded && !isSidebarPinned && (
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/50 z-40 hidden md:block"
            onClick={() => setIsSidebarExpanded(false)}
            aria-hidden
          />
        )}
      </AnimatePresence>

      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      <motion.aside
        initial={false}
        animate={{
          width: isDesktop ? (isSidebarPinned || isSidebarExpanded ? SIDEBAR_WIDTH : SIDEBAR_COLLAPSED) : SIDEBAR_WIDTH,
          x: isDesktop ? 0 : isMobileSidebarOpen ? 0 : "-100%",
        }}
        transition={{ type: "tween", duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
        className="fixed md:relative h-full shrink-0 md:overflow-visible z-30 md:z-50"
      >
        <motion.div
          initial={false}
          animate={{
            width: isDesktop
              ? isSidebarPinned || isSidebarExpanded
                ? SIDEBAR_WIDTH
                : SIDEBAR_COLLAPSED
              : SIDEBAR_WIDTH,
          }}
          transition={{ type: "tween", duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
          onMouseEnter={() => {
            if (isDesktop && !isSidebarPinned) setIsSidebarExpanded(true);
          }}
          onMouseLeave={() => {
            if (isDesktop && !isSidebarPinned) {
              setIsSidebarExpanded(false);
              setIsProfileOpen(false);
            }
          }}
          className={`h-full bg-surface border-r border-rule ${isDesktop && !isSidebarPinned
              ? "absolute left-0 top-0 shadow-[0_8px_24px_rgba(0,0,0,0.12)] overflow-hidden"
              : "relative overflow-hidden shadow-none"
            }`}
        >
          <div
            className="h-full flex flex-col"
            style={{ width: SIDEBAR_WIDTH }}
          >
            <div className="flex items-center border-b border-rule h-14 shrink-0 w-full min-w-0 px-2">
              <div className="w-[52px] shrink-0 flex justify-center items-center py-2">
                <Link href="/" className="shrink-0 block">
                  <img
                    src="/semplycode.png"
                    alt="Semplycode"
                    className="w-9 h-9 rounded-xl"
                  />
                </Link>
              </div>
              {showSidebarLabels && (
                <span
                  className={`font-semibold text-[17px] text-ink whitespace-nowrap overflow-hidden transition-[opacity,max-width,width] duration-150 ease-out ${labelReveal}`}
                >
                  Semplycode
                </span>
              )}
              {showSidebarLabels && isDesktop && (
                <button
                  type="button"
                  onClick={toggleSidebarPin}
                  title={isSidebarPinned ? t.unpinSidebarHover : t.pinSidebarOpen}
                  aria-label={isSidebarPinned ? t.unpinSidebar : t.pinSidebar}
                  aria-pressed={isSidebarPinned}
                  className={`ml-auto mr-1 shrink-0 w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${isSidebarPinned ? "bg-brand-wash border-brand-rule text-brand-ink" : "bg-raised border-rule text-muted hover:text-ink hover:border-rule-strong"}`}
                >
                  {isSidebarPinned ? <PinOff size={16} /> : <Pin size={16} />}
                </button>
              )}
            </div>

            <nav className="flex-1 py-5 px-4 min-h-0 overflow-y-auto overflow-x-hidden">
              {!showSidebarLabels ? (
                <div className="flex flex-col items-center gap-3 py-2">
                  <button type="button" onClick={startNewChat} title={t.newChatA11y} aria-label={t.newChatA11y} data-tour="history" className="w-10 h-10 rounded-xl bg-brand hover:opacity-90 text-on-brand flex items-center justify-center transition-colors">
                    <Plus size={18} />
                  </button>
                  <button type="button" onClick={() => setIsSidebarExpanded(true)} title={t.searchChats} aria-label={t.searchChats} className="w-10 h-10 rounded-xl bg-raised border border-rule text-ink-2 hover:text-ink hover:border-rule-strong flex items-center justify-center transition-colors">
                    <Search size={16} />
                  </button>
                  <button type="button" onClick={() => setIsSidebarExpanded(true)} title={t.projects} aria-label={t.projects} className="w-10 h-10 rounded-xl bg-raised border border-rule text-ink-2 hover:text-ink hover:border-rule-strong flex items-center justify-center transition-colors">
                    <FolderKanban size={16} />
                  </button>
                  <button type="button" onClick={() => setIsSidebarExpanded(true)} title={t.recentChats} aria-label={t.recentChats} className="w-10 h-10 rounded-xl bg-raised border border-rule text-ink-2 hover:text-ink hover:border-rule-strong flex items-center justify-center transition-colors">
                    <FileCode size={16} />
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {user ? (
                    <>
                      <button
                        type="button"
                        onClick={startNewChat}
                        className="w-full flex items-center gap-3.5 p-3.5 rounded-xl bg-brand hover:opacity-90 text-on-brand transition-colors"
                      >
                        <Plus size={20} className="shrink-0" />
                        <span className="text-[15px] font-semibold whitespace-nowrap">
                          {t.newChat}
                        </span>
                      </button>

                      {openThreadsList}

                      {/* Search filter */}
                      {chatHistory.length > 0 && (
                        <div className="relative mb-2">
                          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                          <input
                            type="text"
                            value={historySearch}
                            onChange={(e) => setHistorySearch(e.target.value)}
                            placeholder={t.searchChatsPlaceholder}
                            className="w-full bg-raised border border-rule rounded-xl pl-9 pr-3 py-2 text-[13px] text-ink-2 placeholder:text-muted focus:outline-none focus:border-brand"
                          />
                        </div>
                      )}

                      {/* --- SEZIONE PROGETTI --- */}
                      <div className="pt-1.5 pb-2.5 border-b border-rule space-y-2.5">
                        <div className="flex items-center justify-between px-1">
                          <div className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                            <FolderKanban size={15} className="text-brand-ink" />
                            <span>{t.projects}</span>
                            {projects.length > 0 && (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-brand-wash text-brand-ink border border-brand-rule">
                                {projects.length}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsCreatingProject(!isCreatingProject)}
                            className="p-1.5 text-ink-2 hover:text-ink rounded-lg hover:bg-raised transition-colors"
                            title={t.newProject}
                            aria-label={t.createNewProject}
                          >
                            <FolderPlus size={16} />
                          </button>
                        </div>

                        {/* Form creazione progetto inline */}
                        {isCreatingProject && (
                          <form
                            onSubmit={handleCreateProject}
                            className="p-2.5 rounded-xl bg-raised border border-brand-rule space-y-2 animate-in fade-in"
                          >
                            <input
                              autoFocus
                              type="text"
                              value={newProjectName}
                              onChange={(e) => setNewProjectName(e.target.value)}
                              placeholder={t.projectNamePlaceholder}
                              className="w-full bg-page border border-rule rounded-lg px-2.5 py-1.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-brand"
                            />

                            {/* Color dots */}
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <span className="text-[11px] text-muted mr-1">{t.color}</span>
                              {PROJECT_COLORS.map((col) => (
                                <button
                                  key={col.id}
                                  type="button"
                                  onClick={() => setNewProjectColor(col.id)}
                                  className={`w-4 h-4 rounded-full ${col.bg} transition-transform ${newProjectColor === col.id ? "ring-2 ring-ink scale-110" : "opacity-70 hover:opacity-100"
                                    }`}
                                  title={col.label}
                                />
                              ))}
                            </div>

                            <div className="flex gap-1.5 pt-1">
                              <button
                                type="submit"
                                className="flex-1 py-1 bg-brand hover:opacity-90 text-on-brand text-[11px] font-semibold rounded-md transition-colors"
                              >
                                {t.create}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCreatingProject(false);
                                  setNewProjectName("");
                                }}
                                className="px-2.5 py-1 text-[11px] text-ink-2 hover:text-ink rounded-md border border-rule"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          </form>
                        )}

                        {/* Lista Progetti */}
                        {projects.length > 0 && (
                          <div className="space-y-1">
                            {projects.map((proj) => {
                              const colorConfig = getProjectColor(proj.color);
                              const isExpanded = !!expandedFolders[proj.id];
                              const projChats = chatHistory.filter((c) => chatProjectMap[c._id] === proj.id);
                              const filteredProjChats = projChats.filter((c) =>
                                !historySearch || c.title?.toLowerCase().includes(historySearch.toLowerCase())
                              );

                              return (
                                <div key={proj.id} className="rounded-lg bg-raised border border-rule overflow-hidden">
                                  {/* Progetto Header */}
                                  <div className="group/proj flex items-center justify-between p-1.5 hover:bg-raised transition-colors">
                                    <button
                                      type="button"
                                      onClick={() => setExpandedFolders((prev) => ({ ...prev, [proj.id]: !isExpanded }))}
                                      className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                                    >
                                      <ChevronRight
                                        size={12}
                                        className={`text-muted transition-transform ${isExpanded ? "rotate-90" : ""}`}
                                      />
                                      <Folder size={13} className={colorConfig.text} />
                                      {renameProjectId === proj.id ? (
                                        <form
                                          onSubmit={(e) => handleRenameProject(e, proj.id)}
                                          onClick={(e) => e.stopPropagation()}
                                          className="flex items-center gap-1 flex-1 min-w-0"
                                        >
                                          <input
                                            autoFocus
                                            type="text"
                                            value={renameProjectTitle}
                                            onChange={(e) => setRenameProjectTitle(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === "Escape") setRenameProjectId(null);
                                            }}
                                            className="bg-page border border-brand-rule rounded px-1.5 py-0.5 text-xs text-ink focus:outline-none w-full"
                                          />
                                          <button type="submit" className="p-0.5 text-brand-ink">
                                            <Check size={11} />
                                          </button>
                                        </form>
                                      ) : (
                                        <span className="text-xs font-semibold text-ink-2 truncate">
                                          {proj.name}
                                        </span>
                                      )}
                                    </button>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="text-[11px] text-muted px-1.5 py-0.2 rounded-full bg-brand-wash">
                                        {projChats.length}
                                      </span>
                                      <div className="opacity-0 group-hover/proj:opacity-100 flex items-center gap-0.5 transition-opacity">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setRenameProjectId(proj.id);
                                            setRenameProjectTitle(proj.name);
                                          }}
                                          className="p-1 text-muted hover:text-ink rounded"
                                          title={t.renameProject}
                                        >
                                          <PenLine size={11} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => handleDeleteProject(e, proj.id)}
                                          className="p-1 text-muted hover:text-red-600 dark:hover:text-red-400 rounded"
                                          title={t.deleteProject}
                                        >
                                          <Trash2 size={11} />
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Chat del progetto */}
                                  {isExpanded && (
                                    <div className="pl-3 pr-1 pb-1 pt-0.5 space-y-0.5 border-l-2 border-brand-rule ml-2.5 my-1">
                                      {filteredProjChats.length === 0 ? (
                                        <p className="py-1 px-2 text-[11px] text-muted">
                                          {t.noChatsInProject}
                                        </p>
                                      ) : (
                                        filteredProjChats.map((chat) => (
                                          <div
                                            key={chat._id}
                                            role={renameChat?.chatId === chat._id ? undefined : "button"}
                                            tabIndex={renameChat?.chatId === chat._id ? undefined : 0}
                                            aria-current={currentChatId === chat._id ? "true" : undefined}
                                            onClick={() => {
                                              if (renameChat?.chatId !== chat._id) loadChat(chat);
                                            }}
                                            onKeyDown={(e) => {
                                              if (renameChat?.chatId === chat._id) return;
                                              if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                loadChat(chat);
                                              }
                                            }}
                                            className={`group flex items-center justify-between gap-1 p-1.5 rounded-md cursor-pointer text-xs outline-none transition-colors ${currentChatId === chat._id
                                                ? "bg-brand-wash text-brand-ink border border-brand-rule"
                                                : "text-ink-2 hover:bg-raised hover:text-ink"
                                              }`}
                                          >
                                            {renameChat?.chatId === chat._id ? (
                                              <form
                                                className="flex items-center gap-1 flex-1 min-w-0"
                                                onSubmit={(e) => {
                                                  e.preventDefault();
                                                  submitRenameChat();
                                                }}
                                                onClick={(e) => e.stopPropagation()}
                                              >
                                                <input
                                                  autoFocus
                                                  type="text"
                                                  value={renameChat.title}
                                                  onChange={(e) => setRenameChat({ chatId: chat._id, title: e.target.value })}
                                                  onKeyDown={(e) => {
                                                    if (e.key === "Escape") setRenameChat(null);
                                                  }}
                                                  className="flex-1 min-w-0 bg-page border border-brand-rule rounded px-1.5 py-0.5 text-xs text-ink focus:outline-none"
                                                />
                                                <button
                                                  type="submit"
                                                  className="p-0.5 text-brand-ink hover:text-ink shrink-0"
                                                  aria-label={t.saveName}
                                                >
                                                  <Check size={11} />
                                                </button>
                                              </form>
                                            ) : (
                                              <>
                                                {isChatRunning(chat._id) && <RunningIcon label={t.answering} />}
                                                <span className="truncate flex-1 pr-1 font-medium">
                                                  {chat.title}
                                                </span>
                                                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                                                  <button
                                                    type="button"
                                                    onClick={(e: ReactMouseEvent) => {
                                                      e.stopPropagation();
                                                      setMoveChatTarget({ chatId: chat._id, currentProjId: proj.id });
                                                    }}
                                                    className="p-1 text-muted hover:text-ink rounded hover:bg-raised"
                                                    title={t.moveChatToAnotherProject}
                                                    aria-label={t.moveToProject}
                                                  >
                                                    <FolderInput size={11} />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={(e: ReactMouseEvent) => {
                                                      e.stopPropagation();
                                                      setExportMenuChatId(chat._id);
                                                    }}
                                                    className="p-1 text-muted hover:text-ink rounded hover:bg-raised"
                                                    title={t.exportChatOrCode}
                                                    aria-label={t.exportChat}
                                                  >
                                                    <Download size={11} />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={(e: ReactMouseEvent) => {
                                                      e.stopPropagation();
                                                      setRenameChat({ chatId: chat._id, title: chat.title || "" });
                                                    }}
                                                    className="p-1 text-muted hover:text-ink rounded hover:bg-raised"
                                                    title={t.renameChat}
                                                    aria-label={t.renameChat}
                                                  >
                                                    <PenLine size={11} />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={(e: ReactMouseEvent) => deleteChat(e, chat._id)}
                                                    className="p-1 text-muted hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-500/10"
                                                    title={t.deleteChat}
                                                    aria-label={t.deleteChat}
                                                  >
                                                    <Trash2 size={11} />
                                                  </button>
                                                </div>
                                              </>
                                            )}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* --- SEZIONE CHAT RECENTI / SENZA PROGETTO --- */}
                      <div className="space-y-1.5 pt-1.5">
                        <div className="flex items-center justify-between px-1 mb-1.5">
                          <span className="text-xs font-semibold text-ink-2">
                            {projects.length > 0 ? t.withoutProject : t.recentChats}
                          </span>
                          <span className="text-[11px] text-muted">
                            {chatHistory.filter((c) => !chatProjectMap[c._id]).length}
                          </span>
                        </div>

                        {isHistoryLoading ? (
                          Array.from({ length: 3 }).map((_, i) => (
                            <div
                              key={i}
                              className="p-2 rounded-lg bg-raised border border-rule animate-pulse"
                            >
                              <div className="skeleton h-3 w-4/6 mb-2"></div>
                              <div className="skeleton h-2 w-5/6"></div>
                            </div>
                          ))
                        ) : chatHistory.filter((c) => !chatProjectMap[c._id]).length === 0 ? (
                          <p className="px-2 py-2 text-xs text-muted">
                            {projects.length > 0 ? t.allChatsInProjects : t.noSavedChats}
                          </p>
                        ) : (
                          chatHistory
                            .filter((chat) => chat && !chatProjectMap[chat._id] && (
                              !historySearch ||
                              chat.title?.toLowerCase().includes(historySearch.toLowerCase())
                            ))
                            .map((chat) => (
                              <div
                                key={chat._id}
                                role={renameChat?.chatId === chat._id ? undefined : "button"}
                                tabIndex={renameChat?.chatId === chat._id ? undefined : 0}
                                aria-current={currentChatId === chat._id ? "true" : undefined}
                                onClick={() => {
                                  if (renameChat?.chatId !== chat._id) loadChat(chat);
                                }}
                                onKeyDown={(e) => {
                                  if (renameChat?.chatId === chat._id) return;
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    loadChat(chat);
                                  }
                                }}
                                className={`group flex items-center justify-between gap-1.5 p-2.5 rounded-xl cursor-pointer text-[13px] outline-none transition-colors ${currentChatId === chat._id
                                    ? "bg-brand-wash text-brand-ink border border-brand-rule"
                                    : "text-ink-2 hover:bg-raised hover:text-ink"
                                  }`}
                              >
                                {renameChat?.chatId === chat._id ? (
                                  <form
                                    className="flex items-center gap-1 flex-1 min-w-0"
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      submitRenameChat();
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      autoFocus
                                      type="text"
                                      value={renameChat.title}
                                      onChange={(e) => setRenameChat({ chatId: chat._id, title: e.target.value })}
                                      onKeyDown={(e) => {
                                        if (e.key === "Escape") setRenameChat(null);
                                      }}
                                      className="flex-1 min-w-0 bg-page border border-brand-rule rounded px-2 py-1 text-xs text-ink focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      className="p-1 text-brand-ink hover:text-ink shrink-0"
                                      aria-label={t.saveName}
                                    >
                                      <Check size={12} />
                                    </button>
                                  </form>
                                ) : (
                                  <>
                                    {isChatRunning(chat._id) && <RunningIcon label={t.answering} />}
                                    <span className="truncate flex-1 pr-1 font-medium">
                                      {chat.title}
                                    </span>
                                    <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                                      <button
                                        type="button"
                                        onClick={(e: ReactMouseEvent) => {
                                          e.stopPropagation();
                                          setMoveChatTarget({ chatId: chat._id });
                                        }}
                                        className="p-1 text-muted hover:text-ink rounded hover:bg-raised"
                                        title={t.moveToAProject}
                                        aria-label={t.moveToProject}
                                      >
                                        <FolderInput size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e: ReactMouseEvent) => {
                                          e.stopPropagation();
                                          setExportMenuChatId(chat._id);
                                        }}
                                        className="p-1 text-muted hover:text-ink rounded hover:bg-raised"
                                        title={t.exportChatOrCode}
                                        aria-label={t.exportChat}
                                      >
                                        <Download size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e: ReactMouseEvent) => {
                                          e.stopPropagation();
                                          setRenameChat({ chatId: chat._id, title: chat.title || "" });
                                        }}
                                        className="p-1 text-muted hover:text-ink rounded hover:bg-raised"
                                        title={t.renameChat}
                                        aria-label={t.renameChat}
                                      >
                                        <PenLine size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e: ReactMouseEvent) => deleteChat(e, chat._id)}
                                        className="p-1 text-muted hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-500/10"
                                        title={t.deleteChat}
                                        aria-label={t.deleteChat}
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            ))
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="p-3 rounded-xl border border-rule bg-raised space-y-2">
                      <p className="text-xs text-muted leading-relaxed">
                        {t.loginToSaveHistory}
                      </p>
                      <Link
                        href="/login"
                        className="block text-center text-xs font-semibold py-2 rounded-lg border border-rule text-ink-2 hover:text-ink"
                      >
                        {t.login}
                      </Link>
                      <Link
                        href="/register"
                        className="block text-center text-xs font-semibold py-2 rounded-lg bg-brand text-on-brand"
                      >
                        {t.registerFree}
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </nav>

            <div className={`${showSidebarLabels ? "p-3" : "p-2"} border-t border-rule shrink-0 overflow-visible relative z-60`}>
              {user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isProfileOpen;
                      setIsProfileOpen(next);
                      if (next && isDesktop) setIsSidebarExpanded(true);
                    }}
                    className={`w-full flex items-center rounded-xl hover:bg-raised transition-colors min-w-0 ${showSidebarLabels ? "gap-2.5 p-2" : "justify-start py-1.5 pl-4 pr-0"}`}
                  >
                    <div className="w-9 h-9 rounded-full shrink-0 overflow-hidden bg-brand flex items-center justify-center ring-2 ring-rule">
                      {user.image ? (
                        <img
                          src={user.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User size={16} className="text-ink" />
                      )}
                    </div>
                    <div
                      className={`flex-1 text-left min-w-0 overflow-hidden transition-[opacity,max-width,width] duration-150 ease-out ${labelReveal}`}
                    >
                      <p className="text-[13px] font-medium text-ink truncate whitespace-nowrap">
                        {user.firstName || user.email?.split("@")[0]}
                      </p>
                      <p className="text-[11px] text-muted truncate whitespace-nowrap">
                        {user.email}
                      </p>
                    </div>
                    <ChevronDown
                      size={14}
                      className={`shrink-0 text-muted overflow-hidden transition-[opacity,max-width,width] duration-150 ease-out ${showSidebarLabels ? "opacity-100 w-4 delay-100" : "opacity-0 w-0"} ${isProfileOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  <AnimatePresence>
                    {isProfileOpen && (
                      <>
                        <motion.div
                          key="profile-backdrop"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="fixed inset-0 z-55"
                          onClick={() => setIsProfileOpen(false)}
                          aria-hidden
                        />
                        <motion.div
                          key="profile-menu"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.15 }}
                          className="absolute bottom-full left-0 mb-2 w-52 z-100 bg-surface border border-rule rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] overflow-hidden"
                        >
                          <button
                            onClick={() => {
                              setIsProfileOpen(false);
                              router.push("/dashboard");
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-2 hover:bg-raised hover:text-ink transition-colors"
                          >
                            <BarChart3 size={14} />
                            {t.dashboard}
                          </button>
                          <button
                            onClick={() => {
                              setIsProfileOpen(false);
                              router.push("/settings");
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-2 hover:bg-raised hover:text-ink transition-colors"
                          >
                            <Settings size={14} />
                            {t.settings}
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link
                  href="/login"
                  className={`w-full flex items-center rounded-xl hover:bg-raised text-muted transition-colors ${showSidebarLabels ? "gap-2.5 p-2" : "justify-start py-1.5 pl-4 pr-0"}`}
                >
                  <User size={18} className="shrink-0" />
                  <span
                    className={`text-[13px] font-medium whitespace-nowrap overflow-hidden transition-[opacity,max-width,width] duration-150 ease-out ${labelReveal}`}
                  >
                    {t.login}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </motion.div>
      </motion.aside>

      <main className="flex-1 flex min-w-0 overflow-hidden relative z-0">
        <div className="md:hidden fixed top-0 left-0 right-0 z-10 bg-surface border-b border-rule">
          <div className="flex items-center justify-between px-4 h-12">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 hover:bg-raised rounded-lg text-ink-2"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveMobilePanel("editor")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${activeMobilePanel === "editor"
                    ? "bg-brand text-on-brand"
                    : "text-ink-2 hover:bg-raised"
                  }`}
              >
                Editor
              </button>
              <button
                onClick={() => setActiveMobilePanel("insights")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${activeMobilePanel === "insights"
                    ? "bg-brand text-on-brand"
                    : "text-ink-2 hover:bg-raised"
                  }`}
              >
                Chat AI
              </button>
            </div>
          </div>
        </div>

        <section
          className={`flex-1 flex flex-col border-r border-rule bg-page md:flex ${activeMobilePanel === "editor" ? "flex" : "hidden md:flex"} md:mt-0 mt-12`}
        >
          <div className="h-12 border-b border-rule flex items-center justify-between px-3 sm:px-6 bg-surface/50 gap-2 sm:gap-4">
            {code.trim() || activeFile ? (
              <div className="flex items-center gap-2 min-w-0">
                <Cpu size={14} className="text-brand-ink shrink-0" />
                <span className="text-xs font-semibold text-brand-ink truncate">
                  {activeFile ? getLanguageLabel(activeFile.language) : getLanguageLabel(detectedLang)}
                </span>
              </div>
            ) : (
              <span className="shrink-0" aria-hidden />
            )}
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              <QuotaBadge />
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept=".js,.jsx,.ts,.tsx,.py,.java,.cpp,.c,.go,.rs,.php,.sql,.css,.html,.json"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const selected = Array.from(e.target.files || []);
                  handleCodeFiles(selected);
                  e.target.value = "";
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                className="hidden"
                {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const selected = Array.from(e.target.files || []);
                  handleCodeFiles(selected);
                  e.target.value = "";
                }}
              />
              {uploadedFiles.length > 0 && (
                <span className="text-[11px] text-brand-ink font-mono">
                  {uploadedFiles.length} {uploadedFiles.length === 1 ? t.fileWordOne : t.fileWordMany}
                </span>
              )}
            </div>
          </div>
          {uploadedFiles.length > 0 && (
            <div className="flex items-center border-b border-rule bg-surface/60 overflow-x-auto shrink-0" role="tablist" aria-label={t.openFiles}>
              {uploadedFiles.map((file, i) => (
                <div
                  key={`${file.path ?? file.name}-${i}`}
                  role="tab"
                  aria-selected={activeFileIndex === i}
                  title={file.path ?? file.name}
                  onClick={() => selectFileTab(i)}
                  className={`group flex items-center gap-2 px-3 py-2 text-[11px] font-mono whitespace-nowrap border-r border-rule transition-colors cursor-pointer ${activeFileIndex === i
                      ? "bg-page text-brand-ink border-t-2 border-t-brand"
                      : "text-muted hover:text-ink hover:bg-raised"
                    }`}
                >
                  <FileText size={12} className="shrink-0 text-brand-ink" />
                  <span className="max-w-[200px] truncate">{file.path ?? file.name}</span>
                  <button
                    type="button"
                    aria-label={`${t.close} ${file.path ?? file.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeUploadedFile(i);
                    }}
                    className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted hover:text-red-600 dark:hover:text-red-400 transition-opacity"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {!sessionUser && (
            <div className="px-4 py-2 bg-brand-wash border-b border-brand-rule flex items-center justify-between gap-2 text-xs shrink-0">
              <span className="text-ink-2">
                {t.guestBanner}
              </span>
              <Link
                href="/register"
                className="shrink-0 font-semibold text-brand-ink hover:underline"
              >
                {t.registerPerDay}
              </Link>
            </div>
          )}
          <div
            data-tour="editor"
            className="flex-1 overflow-auto font-mono text-sm bg-page min-h-0 max-h-[720px] relative"

          >
            {typeof window !== "undefined" && window.innerWidth < 640 ? (
              <textarea
                value={activeFile?.content ?? code}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) => handleCodeChange(e.target.value)}
                className="w-full h-full p-4 bg-page text-sm font-mono text-ink outline-none"
                placeholder={t.editorPlaceholder}
              />
            ) : (
              <EditorWrapper
                ref={editorRef}
                value={activeFile?.content ?? code}
                onChange={handleCodeChange}
                detectedLang={detectedLang}
              />
            )}
          </div>
        </section>

        <section
          className={`flex-1 flex flex-col border-r border-rule bg-surface/30 md:flex relative ${activeMobilePanel === "insights" ? "flex" : "hidden md:flex"} md:mt-0 mt-12`}
        >
          <div className="h-12 border-b border-rule flex items-center justify-between px-3 sm:px-6 bg-surface/50 md:flex shrink-0">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setInsightsTab("full")}
                className={`flex items-center gap-1.5 py-3 border-b-2 text-[11px] font-semibold transition-colors ${insightsTab === "full"
                    ? "border-brand text-brand-ink"
                    : "border-transparent text-muted hover:text-ink"
                  }`}
              >
                <Brain size={14} />
                {t.fullAnalysis}
              </button>
              <button
                onClick={() => setInsightsTab("files")}
                className={`flex items-center gap-1.5 py-3 border-b-2 text-[11px] font-semibold transition-colors ${insightsTab === "files"
                    ? "border-brand text-brand-ink"
                    : "border-transparent text-muted hover:text-ink"
                  }`}
              >
                <Upload size={14} />
                {t.uploadFilesTab}
                {uploadedFiles.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-brand-wash text-brand-ink text-[11px]">
                    {uploadedFiles.length}
                  </span>
                )}
              </button>
            </div>
            {insightsTab === "full" && messages.some((m) => m.role === "assistant") && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setExportMenuChatId(currentChatId || "current")}
                  className="p-2 text-muted hover:text-ink rounded-lg"
                  title={t.exportChatOrCodeOnly}
                >
                  <Download size={16} />
                </button>
                <button
                  type="button"
                  onClick={shareAnalysis}
                  className="p-2 text-muted hover:text-ink rounded-lg"
                  title={t.shareAnalysis}
                >
                  <Share2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => saveToNotes()}
                  className="p-2 text-muted hover:text-ink rounded-lg"
                  title={t.saveToNotes}
                >
                  <Bookmark size={16} />
                </button>
              </div>
            )}
          </div>

          <div ref={messagesContainerRef} data-tour="report" className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 sm:space-y-6 max-h-[720px]">
            {insightsTab === "full" ? (
              <AnimatePresence mode="wait">
                {messages.length === 0 && isLoading ? (
                  <motion.div
                    key="skeleton"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-4"
                  >
                    <div className="p-4 bg-raised border border-rule rounded-xl">
                      <div className="skeleton h-3 w-3/5 mb-3"></div>
                      <div className="skeleton h-2 w-full mb-2"></div>
                      <div className="skeleton h-2 w-5/6"></div>
                    </div>

                    <div className="p-4 bg-raised border border-rule rounded-xl">
                      <div className="skeleton h-3 w-2/5 mb-3"></div>
                      <div className="skeleton h-2 w-full mb-2"></div>
                      <div className="skeleton h-2 w-4/6"></div>
                    </div>

                    <div className="p-4 bg-raised border border-rule rounded-xl">
                      <div className="skeleton h-3 w-1/3 mb-3"></div>
                      <div className="skeleton h-2 w-full mb-2"></div>
                      <div className="skeleton h-2 w-3/6"></div>
                    </div>
                  </motion.div>
                ) : messages.length === 0 && !isLoading ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16, scale: 0.98 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                    className="h-full flex flex-col items-center justify-center text-center px-4"
                  >
                    <p className="text-lg font-semibold text-ink">
                      {t.welcomeTitle}
                    </p>
                    <p className="text-[13px] text-muted mt-1 mb-5">
                      {t.welcomeSub}
                    </p>
                    <motion.div
                      layoutId="chat-composer"
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="w-full max-w-xl"
                      data-tour="composer-center"
                    >
                      <div className="rounded-2xl border border-rule bg-surface/60 ring-1 ring-rule shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
                        <textarea
                          value={chatInput}
                          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setChatInput(e.target.value)}
                          onKeyDown={(e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              sendChatMessage(chatInput);
                            }
                          }}
                          rows={2}
                          onInput={(e) => {
                            const el = e.currentTarget;
                            el.style.height = "auto";
                            el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
                          }}
                          placeholder={t.composerPlaceholder}
                          className="chat-composer-input w-full bg-transparent px-4 pt-2 pb-1 text-sm text-ink placeholder:text-muted focus:outline-none resize-none max-h-[140px]"
                          disabled={isLoading}
                        />
                        <div className="flex items-center gap-1 px-2.5 pb-2.5">
                          <span data-tour="modes" className="contents">
                            <ModePicker
                              value={analysisType}
                              modes={['correction','revision','creation','full','security','performance','style','debug'] as const}
                              labels={typeLabels}
                              descs={typeDescs}
                              onChange={(m) => setAnalysisType(m)}
                              ariaLabel={uiLang === "en" ? "AI modes" : "Modalità AI"}
                              closeLabel={t.close}
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title={t.attachFile}
                            aria-label={t.attachFile}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                          >
                            <FileText size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => folderInputRef.current?.click()}
                            title={t.folderUploadTitle}
                            aria-label={t.folder}
                            className="w-8 h-8 rounded-full hidden xs:flex items-center justify-center text-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                          >
                            <FolderPlus size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={isZipLoading}
                            onClick={() => zipInputRef.current?.click()}
                            title={t.uploadZip}
                            aria-label={t.uploadZip}
                            className="w-8 h-8 rounded-full hidden xs:flex items-center justify-center text-muted hover:text-ink hover:bg-raised transition-colors shrink-0 disabled:opacity-50"
                          >
                            <Archive size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowGithubComposer((v) => !v)}
                            aria-expanded={showGithubComposer}
                            title={t.importFromGitHub}
                            aria-label={t.importFromGitHub}
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${showGithubComposer ? "text-brand-ink bg-brand-wash" : "text-muted hover:text-ink hover:bg-raised"}`}
                          >
                            <Github size={15} />
                          </button>
                          {uploadedFiles.length > 0 && (
                            <span className="text-[11px] text-brand-ink font-mono ml-0.5">
                              {uploadedFiles.length}/{MAX_UPLOAD_FILES}
                            </span>
                          )}
                          <div className="flex-1" />
                          <button
                            type="button"
                            onClick={() => sendChatMessage(chatInput)}
                            disabled={!chatInput.trim() || isLoading}
                            aria-label={t.sendMessage}
                            className="flex items-center justify-center w-9 h-9 shrink-0 rounded-full bg-brand text-on-brand hover:opacity-90 disabled:opacity-50 transition-colors"
                          >
                            {isLoading ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <Send size={16} />
                            )}
                          </button>
                        </div>
                      </div>
                      {showGithubComposer && (
                        <div className="flex gap-2 mt-2.5">
                          <input
                            type="url"
                            value={githubUrl}
                            onChange={(e: ChangeEvent<HTMLInputElement>) => setGithubUrl(e.target.value)}
                            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                importFromGitHub();
                              }
                            }}
                            placeholder="https://github.com/.../blob/main/file.js"
                            className="flex-1 bg-page border border-rule rounded-xl px-3 py-2 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-brand"
                          />
                          <button
                            type="button"
                            disabled={isGithubLoading || !githubUrl.trim()}
                            onClick={importFromGitHub}
                            className="px-3 py-2 text-xs font-semibold bg-brand-wash text-brand-ink rounded-xl hover:bg-brand/20 disabled:opacity-50"
                          >
                            {isGithubLoading ? "…" : t.import}
                          </button>
                        </div>
                      )}
                      {uploadedFiles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                          {uploadedFiles.map((file, index) => (
                            <span
                              key={`${file.path ?? file.name}-${index}`}
                              title={file.path ?? file.name}
                              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-raised border border-rule text-[11px] text-ink-2"
                            >
                              <FileText size={11} className="text-brand-ink" />
                              <span className="max-w-[200px] truncate">{file.path ?? file.name}</span>
                              <button
                                type="button"
                                aria-label={`${t.remove} ${file.path ?? file.name}`}
                                onClick={() => removeUploadedFile(index)}
                                className="w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
                              >
                                <X size={11} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </motion.div>
                    <div className="flex flex-wrap justify-center gap-2 max-w-xs mt-5">
                      {t.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            setChatInput(suggestion.toLowerCase());
                          }}
                          className="px-3 py-1.5 text-xs rounded-xl border border-rule text-ink-2 hover:text-ink hover:border-rule-strong transition-colors bg-raised"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  <div key="content" className="flex flex-col gap-4 pb-2">
                    {messages.map((m, i) => (
                      <ChatMessage
                        key={`${m.role}-${i}`}
                        message={m}
                        onLineClick={handleLineClick}
                        enableTyping={
                          m.role === "assistant" &&
                          i === messages.length - 1 &&
                          !isLoading &&
                          !m._streamed
                        }
                        onRegenerate={
                          m.role === "assistant" &&
                            i === messages.length - 1 &&
                            !isLoading
                            ? () => regenerateMessage(i)
                            : undefined
                        }
                        onSave={
                          m.role === "assistant" && m.content
                            ? () => saveToNotes(m.content)
                            : undefined
                        }
                        onHandoff={
                          user?.email && m.role === "assistant" && m.content && !isLoading
                            ? () => setHandoffText(stripThinking(m.content))
                            : undefined
                        }
                        highlightedLine={highlightedLine}
                        userAvatar={user?.image || null}
                          userName={
                            [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
                            user?.email?.split("@")[0] ||
                            t.you
                          }
                      />
                    ))}
                    {(() => {
                      const lastMsg = messages[messages.length - 1];
                      const isStreamingContent =
                        !!lastMsg &&
                        lastMsg.role === "assistant" &&
                        stripThinking(lastMsg.content).trim().length > 0;
                      // I puntini/status si vedono SOLO prima che il messaggio inizi a costruirsi.
                      // Una volta che lo streaming ha prodotto contenuto, li nascondiamo
                      // (il cursore di digitazione nel messaggio basta).
                      if (!isLoading || isStreamingContent) return null;
                      return (
                        <div className="flex justify-start">
                          <div className="flex items-center gap-2.5 rounded-2xl px-4 py-3 bg-raised border border-rule">
                            <Loader2 size={15} className="animate-spin text-brand-ink shrink-0" />
                            <span className="text-xs text-ink-2">
                              {getProcessingLabel(elapsedSec, uiLang)}
                            </span>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-brand-wash text-brand-ink border border-brand-rule tabular-nums">
                              {elapsedSec}s
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </AnimatePresence>
            ) : (
              <div className="h-full flex flex-col space-y-4">
                <div
                  onDrop={(e: DragEvent) => {
                    e.preventDefault();
                    setIsDraggingFiles(false);
                    void handleDropFiles(e.dataTransfer);
                  }}
                  onDragOver={(e: DragEvent) => {
                    e.preventDefault();
                    setIsDraggingFiles(true);
                  }}
                  onDragLeave={() => setIsDraggingFiles(false)}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors ${isDraggingFiles
                      ? "border-brand bg-brand-wash"
                      : "border-rule hover:border-rule-strong"
                    }`}
                >
                  <Upload
                    size={28}
                    className="mx-auto mb-3 text-brand-ink opacity-80"
                  />
                  <p className="text-sm font-semibold text-ink mb-1">
                    {t.dropzoneTitle}
                  </p>
                  <p className="text-xs text-muted mb-4">
                    {t.dropzoneSub}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-raised border border-rule rounded-xl text-xs font-medium text-ink-2 hover:text-ink hover:border-rule-strong transition-colors"
                    >
                      <FileText size={14} />
                      {t.chooseFiles}
                    </button>
                    <button
                      type="button"
                      onClick={() => folderInputRef.current?.click()}
                      title={t.chooseFolderTitle}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-raised border border-rule rounded-xl text-xs font-medium text-ink-2 hover:text-ink hover:border-rule-strong transition-colors"
                    >
                      <FolderPlus size={14} />
                      {t.chooseFolder}
                    </button>
                  </div>
                  <p className="text-[11px] text-muted mt-3">
                    Max {MAX_UPLOAD_FILES} {t.uploadLimits}
                  </p>
                  <input
                    ref={zipInputRef}
                    type="file"
                    accept=".zip"
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const f = e.target.files?.[0];
                      if (f) handleZipUpload(f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={isZipLoading}
                    onClick={() => zipInputRef.current?.click()}
                    className="mt-3 inline-flex items-center gap-2 px-4 py-2 border border-rule rounded-xl text-xs text-ink-2 hover:text-ink disabled:opacity-50"
                  >
                    <Archive size={14} />
                    {isZipLoading ? t.extractingZip : t.uploadZip}
                  </button>
                </div>

                <div className="p-4 bg-page/80 border border-rule rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                    <Github size={14} className="text-brand-ink" />
                    {t.importFromGitHub}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={githubUrl}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/.../blob/main/file.js"
                      className="flex-1 bg-page border border-rule rounded-xl px-3 py-2 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      disabled={isGithubLoading || !githubUrl.trim()}
                      onClick={importFromGitHub}
                      className="px-3 py-2 text-xs font-semibold bg-brand-wash text-brand-ink rounded-xl hover:bg-brand/20 disabled:opacity-50"
                    >
                      {isGithubLoading ? "&hellip;" : t.import}
                    </button>
                  </div>
                </div>

                <div className="p-4 bg-page/80 border border-rule rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                    <AlertCircle size={14} className="text-amber-700 dark:text-amber-400" />
                    {t.errorContextLabel}
                  </div>
                  <textarea
                    value={errorContext}
                    onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setErrorContext(e.target.value)}
                    rows={4}
                    placeholder={t.errorContextPlaceholder}
                    className="w-full bg-page border border-rule rounded-xl px-3 py-2 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-brand font-mono"
                  />
                  <p className="text-[11px] text-muted">
                    {t.debugHint}
                  </p>
                </div>

                {uploadedFiles.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ink-2">
                        {t.uploadedFiles} ({uploadedFiles.length}/{MAX_UPLOAD_FILES})
                      </span>
                      <button
                        type="button"
                        onClick={clearUploadedFiles}
                        className="text-[11px] text-red-600 dark:text-red-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        {t.removeAll}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {uploadedFiles.map((file, index) => (
                        <div
                          key={`${file.path ?? file.name}-${index}`}
                          title={file.path ?? file.name}
                          className="flex items-center justify-between gap-3 p-3 bg-page/80 border border-rule rounded-xl"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText
                              size={16}
                              className="text-brand-ink shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm text-ink truncate">
                                {file.path ?? file.name}
                              </p>
                              <p className="text-[11px] text-muted">
                                {file.language}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeUploadedFile(index)}
                            className="text-[11px] text-muted hover:text-red-600 dark:hover:text-red-400 shrink-0"
                          >
                            {t.remove}
                          </button>
                        </div>
                      ))}
                    </div>
                    {isLoading && (
                      <p className="text-xs text-brand-ink text-center">
                        {t.analyzingFiles}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {!isNearBottom && messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stickRef.current = true;
                setIsNearBottom(true);
                scrollToBottom(true);
              }}
              className="absolute bottom-36 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand text-on-brand text-xs font-semibold hover:opacity-90 transition-colors"
              aria-label="Vai in fondo"
            >
              <ChevronDown size={14} />
              {uiLang === "en" ? "Bottom" : "Vai in fondo"}
            </button>
          )}

          {messages.length === 0 && !isLoading ? null : (
          <motion.div layoutId="chat-composer" data-tour="composer-bottom" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="p-2.5 sm:p-4 border-t border-rule bg-page/80">
            <div className="rounded-2xl border border-rule bg-surface/60 ring-1 ring-rule shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
              <textarea
                value={chatInput}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setChatInput(e.target.value)}
                onKeyDown={(e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendChatMessage(chatInput);
                  }
                }}
                rows={2}
                onInput={(e) => {
                  const el = e.currentTarget;
                  el.style.height = "auto";
                  el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
                }}
                placeholder={t.composerPlaceholder}
                className="chat-composer-input w-full bg-transparent px-4 pt-2 pb-1 text-sm text-ink placeholder:text-muted focus:outline-none resize-none max-h-[140px]"
                disabled={isLoading}
              />
              <div className="flex items-center gap-1 px-2.5 pb-2.5" data-tour="upload">
                <span data-tour="modes" className="contents">
                  <ModePicker
                    value={analysisType}
                    modes={['correction','revision','creation','full','security','performance','style','debug'] as const}
                    labels={typeLabels}
                    descs={typeDescs}
                    onChange={(m) => setAnalysisType(m)}
                    ariaLabel={uiLang === "en" ? "AI modes" : "Modalità AI"}
                    closeLabel={t.close}
                  />
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={t.attachFile}
                  aria-label={t.attachFile}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                >
                  <FileText size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  title={t.folderUploadTitle}
                  aria-label={t.folder}
                  className="w-8 h-8 rounded-full hidden xs:flex items-center justify-center text-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                >
                  <FolderPlus size={15} />
                </button>
                <button
                  type="button"
                  disabled={isZipLoading}
                  onClick={() => zipInputRef.current?.click()}
                  title={t.uploadZip}
                  aria-label={t.uploadZip}
                  className="w-8 h-8 rounded-full hidden xs:flex items-center justify-center text-muted hover:text-ink hover:bg-raised transition-colors shrink-0 disabled:opacity-50"
                >
                  <Archive size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowGithubComposer((v) => !v)}
                  aria-expanded={showGithubComposer}
                  title={t.importFromGitHub}
                  aria-label={t.importFromGitHub}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${showGithubComposer ? "text-brand-ink bg-brand-wash" : "text-muted hover:text-ink hover:bg-raised"}`}
                >
                  <Github size={15} />
                </button>
                {uploadedFiles.length > 0 && (
                  <span className="text-[11px] text-brand-ink font-mono ml-0.5">
                    {uploadedFiles.length}/{MAX_UPLOAD_FILES}
                  </span>
                )}
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => sendChatMessage(chatInput)}
                  disabled={!chatInput.trim() || isLoading}
                  aria-label={t.sendMessage}
                  className="flex items-center justify-center w-9 h-9 shrink-0 rounded-full bg-brand text-on-brand hover:opacity-90 disabled:opacity-50 transition-colors"
                >
                  {isLoading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Send size={16} />
                  )}
                </button>
              </div>
            </div>
            {showGithubComposer && (
              <div className="flex gap-2 mt-2">
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setGithubUrl(e.target.value)}
                  onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      importFromGitHub();
                    }
                  }}
                  placeholder="https://github.com/.../blob/main/file.js"
                  className="flex-1 bg-page border border-rule rounded-xl px-3 py-2 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-brand"
                />
                <button
                  type="button"
                  disabled={isGithubLoading || !githubUrl.trim()}
                  onClick={importFromGitHub}
                  className="px-3 py-2 text-xs font-semibold bg-brand-wash text-brand-ink rounded-xl hover:bg-brand/20 disabled:opacity-50"
                >
                  {isGithubLoading ? "…" : t.import}
                </button>
              </div>
            )}
            {uploadedFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {uploadedFiles.map((file, index) => (
                  <span
                    key={`${file.path ?? file.name}-${index}`}
                    title={file.path ?? file.name}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-raised border border-rule text-[11px] text-ink-2"
                  >
                    <FileText size={11} className="text-brand-ink" />
                    <span className="max-w-[200px] truncate">{file.path ?? file.name}</span>
                    <button
                      type="button"
                      aria-label={`${t.remove} ${file.path ?? file.name}`}
                      onClick={() => removeUploadedFile(index)}
                      className="w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-muted mt-1.5 text-center">
              {t.composerHint}
            </p>
          </motion.div>
          )}
        </section>


      </main>

      {showOnboarding && (
        <Onboarding onClose={() => setShowOnboarding(false)} />
      )}

      {applyModal && (
        <CodeApplyModal
          oldCode={applyModal.oldCode}
          newCode={applyModal.newCode}
          filePath={applyModal.filePath}
          onClose={() => setApplyModal(null)}
          onApply={(newCode: string) => {
            if (!newCode.trim()) {
              setApplyModal(null);
              return;
            }
            // Applica solo al file attivo: preserva gli altri file/upload.
            if (applyModal.fileIndex !== null && uploadedFiles.length > 0) {
              const idx = Math.min(Math.max(applyModal.fileIndex, 0), uploadedFiles.length - 1);
              const updated = uploadedFiles.map((f, i) =>
                i === idx ? { ...f, content: newCode } : f,
              );
              setUploadedFiles(updated);
              setCode(buildCombinedCodeFromFiles(updated));
              setDetectedLang(updated[idx]?.language || detectLanguage(newCode));
              setApplyModal(null);
              performAutoAnalysisRef.current?.(newCode, updated[idx]?.language);
            } else {
              setCode(newCode);
              setDetectedLang(detectLanguage(newCode));
              setApplyModal(null);
              performAutoAnalysisRef.current?.(newCode);
            }
          }}
        />
      )}

      {handoffText !== null && (
        <AgentHandoffDialog
          text={handoffText}
          onClose={() => setHandoffText(null)}
          onReply={addAgentReply}
        />
      )}

      {limitModal && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/70 p-4">
          <div className="max-w-md w-full bg-surface border border-rule rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <h3 className="text-lg font-semibold text-ink mb-2">{t.limitReached}</h3>
            <p className="text-sm text-ink-2 mb-6">{getLimitText(limitModal.code, limitModal.message)}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              {limitModal.code === "GUEST_LIMIT" ? (
                <Link
                  href="/register"
                  className="flex-1 text-center py-2.5 rounded-xl bg-brand text-on-brand font-semibold text-sm"
                  onClick={() => setLimitModal(null)}
                >
                  {t.createFreeAccount}
                </Link>
              ) : (
                <Link
                  href="/pricing"
                  className="flex-1 text-center py-2.5 rounded-xl bg-brand text-on-brand font-semibold text-sm"
                  onClick={() => setLimitModal(null)}
                >
                  {t.upgrade}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setLimitModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-rule text-ink-2 text-sm"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {shareUrl && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-surface border border-brand-rule rounded-xl text-xs text-ink-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)] max-w-md truncate">
          {t.linkCopied} {shareUrl}
          <button
            type="button"
            className="ml-2 text-brand-ink"
            onClick={() => setShareUrl(null)}
          >
            OK
          </button>
        </div>
      )}

      {moveChatTarget && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/75 p-4">
          <div className="max-w-md w-full bg-surface border border-rule rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.12)] space-y-4">
            <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-ink flex items-center gap-2">
                  <FolderInput size={18} className="text-brand-ink" /> {t.moveToProjectTitle}
                </h3>
              <button
                type="button"
                onClick={() => setMoveChatTarget(null)}
                className="p-1 text-ink-2 hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-ink-2">
              {t.moveChooseProject}
            </p>

            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              <button
                type="button"
                onClick={() => handleAssignChatToProject(moveChatTarget.chatId, null)}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs text-left transition-colors ${!moveChatTarget.currentProjId
                    ? "bg-brand-wash border-brand-rule text-brand-ink font-semibold"
                    : "bg-raised border-rule text-ink-2 hover:border-rule-strong"
                  }`}
              >
                <span className="flex items-center gap-2">
                  <FolderX size={16} className="text-muted" /> {t.noProjectOption}
                </span>
                {!moveChatTarget.currentProjId && <Check size={14} className="text-brand-ink" />}
              </button>

              {projects.map((proj) => {
                const colorConfig = getProjectColor(proj.color);
                const isCurrent = moveChatTarget.currentProjId === proj.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => handleAssignChatToProject(moveChatTarget.chatId, proj.id)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs text-left transition-colors ${isCurrent
                        ? "bg-brand-wash border-brand-rule text-brand-ink font-semibold"
                        : "bg-raised border-rule text-ink-2 hover:border-rule-strong"
                      }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className={`w-3 h-3 rounded-full ${colorConfig.bg}`} />
                      <span className="font-medium text-ink">{proj.name}</span>
                    </span>
                    {isCurrent && <Check size={14} className="text-brand-ink" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-rule flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoveChatTarget(null);
                  setIsCreatingProject(true);
                  if (isDesktop) setIsSidebarExpanded(true);
                }}
                className="flex-1 py-2 text-xs font-semibold text-brand-ink bg-brand-wash border border-brand-rule rounded-xl hover:bg-raised transition-colors flex items-center justify-center gap-1.5"
              >
                <Plus size={14} /> {t.createNewProjectBtn}
              </button>
              <button
                type="button"
                onClick={() => setMoveChatTarget(null)}
                className="px-4 py-2 text-xs text-ink-2 border border-rule rounded-xl hover:text-ink"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {exportMenuChatId && (() => {
        const targetChat =
          exportMenuChatId === "current"
            ? {
              _id: currentChatId || "current",
              title: t.currentConversation,
              messages: messages,
              language: detectedLang,
            }
            : chatHistory.find((c) => c._id === exportMenuChatId) || {
              _id: exportMenuChatId,
              title: t.conversation,
              messages: messages,
              language: detectedLang,
            };

        return (
          <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/75 p-4">
            <div className="max-w-md w-full bg-surface border border-rule rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.12)] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-ink flex items-center gap-2">
                  <Download size={18} className="text-brand-ink" /> {t.exportTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setExportMenuChatId(null)}
                  className="p-1 text-ink-2 hover:text-ink"
                >
                  <X size={18} />
                </button>
              </div>

              <p className="text-xs text-ink-2">
                {t.exportFormatFor} <span className="text-ink font-medium">&quot;{targetChat.title}&quot;</span>:
              </p>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => handleExportChat(targetChat, "full")}
                  className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-rule bg-raised hover:border-rule-strong text-left transition-colors group"
                >
                  <div className="p-2 rounded-lg bg-brand-wash text-brand-ink border border-brand-rule">
                    <FileText size={20} />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-ink block">{t.exportFull}</span>
                    <span className="text-xs text-ink-2 leading-relaxed block mt-0.5">
                      {t.exportFullDesc}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportChat(targetChat, "code")}
                  className="w-full flex items-start gap-3 p-3.5 rounded-xl border border-rule bg-raised hover:border-rule-strong text-left transition-colors group"
                >
                  <div className="p-2 rounded-lg bg-brand-wash text-brand-ink border border-rule">
                    <FileCode size={20} />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-ink block">{t.exportCodeOnly}</span>
                    <span className="text-xs text-ink-2 leading-relaxed block mt-0.5">
                      {t.exportCodeDescA}<code className="text-brand-ink">.py</code>, <code className="text-brand-ink">.ts</code>, <code className="text-brand-ink">.html</code>{t.exportCodeDescB}
                    </span>
                  </div>
                </button>
              </div>

              <div className="pt-2 border-t border-rule flex items-center justify-between text-[11px] text-muted">
                <Link
                  href="/settings"
                  className="hover:text-ink underline underline-offset-2 flex items-center gap-1"
                  onClick={() => setExportMenuChatId(null)}
                >
                  <Settings size={12} /> {t.configureExport}
                </Link>
                <button
                  type="button"
                  onClick={() => setExportMenuChatId(null)}
                  className="px-3 py-1 text-ink-2 hover:text-ink rounded-lg"
                >
                  {t.close}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {exportNotice && (
        <div className="fixed bottom-6 right-6 z-100 flex items-center gap-2.5 px-4 py-3 bg-raised border border-brand-rule text-ink rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.12)] text-xs font-semibold animate-in fade-in slide-in-from-bottom-2">
          <Check size={16} className="text-brand-ink shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {confirmDeleteChatId && (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/70 p-4">
          <div className="max-w-sm w-full bg-surface border border-rule rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <h3 className="text-lg font-semibold text-ink mb-2">{t.deleteChatTitle}</h3>
            <p className="text-sm text-ink-2 mb-6">
              {t.deleteChatConfirm}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={confirmDeleteChat}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-ink font-semibold text-sm hover:bg-red-500 transition-colors"
              >
                {t.delete}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteChatId(null)}
                className="flex-1 py-2.5 rounded-xl border border-rule text-ink-2 text-sm hover:text-ink transition-colors"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
