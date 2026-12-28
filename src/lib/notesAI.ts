import { chatWithAI } from '@/lib/ai-provider';
import { AI_DATA_RULES } from '@/lib/chatPrompt';
import { once } from '@/lib/rateLimiter';
import {
  buildCategorizationPrompt,
  buildQuizPrompt,
  buildRelatedPrompt,
  extractJson,
  type CategorizationResult,
  type QuizResult,
} from '@/lib/notesPrompts';
import {
  listCategories,
  getOrCreateCategories,
  setNoteCategories,
  updateNote,
  listNotes,
} from '@/lib/notesDb';
import type { Note, Category, NoteWithRelations } from '@/lib/supabase/types';

const CATEGORY_MODEL =
  process.env.NOTES_AI_MODEL || process.env.AI_MODEL || 'qwen/qwen3-coder-plus:free';

/** Chiamate AI del cassetto: non usano crediti, quindi hanno un tetto orario per utente. */
async function askNotesAI(userId: string, role: string, prompt: string) {
  if (!(await once(`notes-ai:${userId}`, 60 * 60 * 1000, 60)).allowed) {
    throw new Error('Troppe richieste, riprova più tardi');
  }
  return chatWithAI({
    messages: [
      { role: 'system', content: `${role} Rispondi solo con JSON.\n\n${AI_DATA_RULES}` },
      { role: 'user', content: prompt },
    ],
    model: CATEGORY_MODEL,
  });
}

/**
 * Categorizza una nota in background: riusa le categorie esistenti
 * dell'account e crea solo quelle mancanti. Idempotente (sostituisce
 * le categorie della nota) e aggiorna lo status a 'ready'.
 * In caso di errore AI la nota resta salvata (status 'pending').
 */
export async function categorizeNoteWithAI(
  userId: string,
  note: Note,
): Promise<Category[]> {
  try {
    const existingCategories = await listCategories(userId);
    const prompt = buildCategorizationPrompt({
      code: note.snippet_code,
      explanation: note.explanation,
      language: note.language,
      existingCategories,
    });

    const result = await askNotesAI(userId, 'Sei un sistema di classificazione.', prompt);

    const parsed = extractJson<CategorizationResult>(result.content);
    if (!parsed || !Array.isArray(parsed.category_ids)) {
      throw new Error('Categorizzazione: risposta AI non valida');
    }

    // La risposta può essere manipolata dal testo della nota: valgono solo gli id
    // dell'utente e una nuova categoria breve, come chiede il prompt.
    const names = (Array.isArray(parsed.new_categories) ? parsed.new_categories : [])
      .filter((n) => typeof n === 'string')
      .slice(0, 1)
      .map((n) => n.slice(0, 40));
    const newCategories = await getOrCreateCategories(userId, names);
    const categoryIds = [
      ...existingCategories.map((c) => c.id).filter((id) => parsed.category_ids.includes(id)),
      ...newCategories.map((c) => c.id),
    ];

    await setNoteCategories(userId, note.id, categoryIds);
    await updateNote(userId, note.id, { status: 'ready' });

    const all = await listCategories(userId);
    return all.filter((c) => categoryIds.includes(c.id));
  } catch (error) {
    console.error('[notesAI] categorize failed:', error);
    // La nota resta salvata; il batch potrà ritentare.
    return [];
  }
}

/** Genera un mini-quiz a scelta multipla a partire dalla nota. */
export async function generateQuizForNote(userId: string, note: Note): Promise<QuizResult> {
  const prompt = buildQuizPrompt({
    title: note.title,
    code: note.snippet_code,
    explanation: note.explanation,
    language: note.language,
  });

  const result = await askNotesAI(userId, 'Sei un tutor di programmazione.', prompt);

  const parsed = extractJson<QuizResult>(result.content);
  if (
    !parsed ||
    typeof parsed.question !== 'string' ||
    !Array.isArray(parsed.options) ||
    parsed.options.length !== 4 ||
    !parsed.options.every((o) => typeof o === 'string') ||
    typeof parsed.correct !== 'number' ||
    parsed.correct < 0 ||
    parsed.correct > 3
  ) {
    throw new Error('Quiz: risposta AI non valida');
  }
  return {
    question: parsed.question,
    options: parsed.options,
    correct: parsed.correct,
    explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
  };
}

/**
 * Trova note correlate semanticamente usando l'AI.
 * Riceve le note candidate (già filtrate per utente) e restituisce gli id.
 */
export async function findRelatedNotesWithAI(
  userId: string,
  note: Note,
  candidates: NoteWithRelations[],
): Promise<string[]> {
  if (!candidates.length) return [];
  try {
    const prompt = buildRelatedPrompt({
      title: note.title,
      explanation: note.explanation,
      candidates: candidates.map((c) => ({ id: c.id, title: c.title, explanation: c.explanation })),
    });

    const result = await askNotesAI(userId, 'Sei un tutor di programmazione.', prompt);

    const parsed = extractJson<{ related_ids: string[] }>(result.content);
    if (!parsed || !Array.isArray(parsed.related_ids)) return [];

    const ids = new Set(candidates.map((c) => c.id));
    return [...new Set(parsed.related_ids)].filter((id) => ids.has(id)).slice(0, 3);
  } catch (error) {
    console.error('[notesAI] related failed:', error);
    return [];
  }
}
