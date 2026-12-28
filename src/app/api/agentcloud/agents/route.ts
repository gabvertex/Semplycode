import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, unauthorizedResponse } from '@/lib/api-auth';
import {
  deleteConnection,
  getConnection,
  listAgents,
  runAgent,
  MAX_INSTRUCTION_CHARS,
  MAX_TEXT_CHARS,
  type AgentCloudFailure,
} from '@/lib/agentcloud';
import { once } from '@/lib/rateLimiter';
import { reqLang, tr } from '@/lib/serverLang';

// Un agente può lavorare qualche minuto prima di rispondere.
export const maxDuration = 300;

const notConnected = (req: NextRequest) =>
  NextResponse.json(
    { connected: false, error: tr(req, 'Collega AgentCloud per usare gli agenti.', 'Link AgentCloud to use its agents.') },
    { status: 409 },
  );

async function failure(email: string, result: AgentCloudFailure) {
  if (result.status !== 401) return NextResponse.json({ error: result.message }, { status: 502 });
  // Chiave revocata da AgentCloud: il collegamento non esiste più.
  await deleteConnection(email);
  return NextResponse.json({ connected: false, error: result.message }, { status: 409 });
}

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorizedResponse();
  const connection = await getConnection(user.email);
  if (!connection) return notConnected(req);
  const result = await listAgents(connection.key, reqLang(req));
  return result.ok ? NextResponse.json({ agents: result.data }) : failure(user.email, result);
}

/** `{ agent, instruction, text }` → `{ reply }`. Consuma i crediti di AgentCloud, non quelli di Semplycode. */
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorizedResponse();

  const body = await req.json().catch(() => null);
  const agent = typeof body?.agent === 'string' ? body.agent.trim() : '';
  const instruction = typeof body?.instruction === 'string' ? body.instruction.trim() : '';
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!agent || !instruction || !text) {
    return NextResponse.json(
      { error: tr(req, 'Scegli un agente e scrivi cosa deve fare.', 'Pick an agent and write what it should do.') },
      { status: 400 },
    );
  }
  if (instruction.length > MAX_INSTRUCTION_CHARS || text.length > MAX_TEXT_CHARS) {
    return NextResponse.json(
      { error: tr(req, 'Il testo è troppo lungo per essere passato a un agente.', 'The text is too long to hand to an agent.') },
      { status: 413 },
    );
  }

  if (!(await once(`agentcloud:${user.email}`, 60_000, 10)).allowed) {
    return NextResponse.json(
      { error: tr(req, 'Troppe richieste: riprova tra un minuto.', 'Too many requests: try again in a minute.') },
      { status: 429 },
    );
  }

  const connection = await getConnection(user.email);
  if (!connection) return notConnected(req);
  const result = await runAgent(connection.key, reqLang(req), agent, instruction, text);
  return result.ok ? NextResponse.json({ reply: result.data }) : failure(user.email, result);
}
