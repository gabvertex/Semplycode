import { NextRequest, NextResponse } from 'next/server';
import { once as rateOnce } from '@/lib/rateLimiter';
import { getAuthUser } from '@/lib/api-auth';
import { findUserByEmail } from '@/lib/supabase/db';
import { clientIp } from '@/lib/clientIp';
import { supportTier, type SupportTier } from '@/lib/support';
import { tr } from '@/lib/serverLang';

const FEEDBACK_TO = process.env.FEEDBACK_TO_EMAIL || 'gabriele.forestieri0912@gmail.com';

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 5;

const CATEGORIES = new Set(['general', 'bug', 'feature', 'support', 'other']);

const TIER_PREFIX: Record<SupportTier, string> = {
  priority: '[PRIORITÀ · Pro] ',
  email: '[Starter] ',
  standard: '',
};

/**
 * Controlla la richiesta e prepara l'email per FormSubmit. La spedisce il
 * browser (vedi feedback/page.tsx): FormSubmit risponde 403 ai server di Vercel.
 */
export async function POST(req: NextRequest) {
  try {
    const { name, email, category, message } = (await req.json()) as {
      name?: string;
      email?: string;
      category?: string;
      message?: string;
    };

    // Utente loggato: la risposta va all'email verificata dell'account e la
    // richiesta porta il livello di supporto del suo piano (vedi lib/support.ts).
    const authUser = await getAuthUser(req);
    const account = authUser ? await findUserByEmail(authUser.email).catch(() => null) : null;
    const plan = authUser ? account?.plan || 'free' : 'guest';
    const tier: SupportTier = authUser ? supportTier(plan) : 'standard';

    const cleanName = (name || '').trim().slice(0, 100);
    const cleanEmail = (authUser?.email || email || '').trim().slice(0, 200);
    const cleanCategory = (category || 'general').trim();
    const cleanMessage = (message || '').trim().slice(0, 5000);

    if (!cleanName || !cleanEmail || !cleanMessage) {
      return NextResponse.json({ error: tr(req, 'Nome, email e messaggio sono obbligatori.', 'Name, email and message are required.') }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: tr(req, 'Email non valida.', 'Invalid email.') }, { status: 400 });
    }
    if (!CATEGORIES.has(cleanCategory)) {
      return NextResponse.json({ error: tr(req, 'Categoria non valida.', 'Invalid category.') }, { status: 400 });
    }

    const rlKey = authUser ? `feedback:user:${authUser.email}` : `feedback:${clientIp(req)}`;
    const rl = await rateOnce(rlKey, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: tr(req, 'Troppi feedback inviati. Riprova più tardi.', 'Too many messages sent. Try again later.'), remaining: rl.remaining, reset: rl.reset },
        { status: 429 }
      );
    }

    return NextResponse.json({
      ok: true,
      tier,
      mail: {
        action: `https://formsubmit.co/ajax/${encodeURI(FEEDBACK_TO)}`,
        fields: {
          _subject: `${TIER_PREFIX[tier]}[Semplycode] ${cleanCategory === 'support' ? 'Supporto' : 'Feedback'} (${cleanCategory}) — ${cleanName}`,
          _template: 'box',
          Nome: cleanName,
          email: cleanEmail, // FormSubmit lo usa come indirizzo di risposta
          Account: authUser ? 'verificato' : 'ospite',
          Piano: plan,
          Categoria: cleanCategory,
          Messaggio: cleanMessage,
        },
      },
    });
  } catch (error) {
    console.error('feedback error:', error);
    return NextResponse.json(
      {
        error: tr(req, 'Errore interno del server', 'Internal server error'),
        details: process.env.NODE_ENV === 'development' ? (error as Error).message : undefined,
      },
      { status: 500 }
    );
  }
}
