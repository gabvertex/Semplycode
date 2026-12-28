import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, unauthorizedResponse } from '@/lib/api-auth';
import { deleteConnection, getConnection, revokeKey } from '@/lib/agentcloud';
import { tr } from '@/lib/serverLang';

/** Stato del collegamento con AgentCloud. */
export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorizedResponse();
  const connection = await getConnection(user.email);
  return NextResponse.json({ connected: Boolean(connection), email: connection?.email ?? null });
}

export async function DELETE(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorizedResponse();

  const connection = await getConnection(user.email);
  const revoked = connection ? await revokeKey(connection.key) : true;
  if (!(await deleteConnection(user.email))) {
    return NextResponse.json(
      { error: tr(req, 'Non è stato possibile scollegare. Riprova.', 'Could not unlink. Try again.') },
      { status: 500 },
    );
  }
  // `revoked: false`: la chiave è sparita da qui ma AgentCloud non ha confermato.
  return NextResponse.json({ ok: true, revoked });
}
