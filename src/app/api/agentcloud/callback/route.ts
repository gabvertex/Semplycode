import { NextRequest, NextResponse } from 'next/server';
import { CONNECT_COOKIE, exchangeCode, revokeKey, saveConnection, verifyConnect } from '@/lib/agentcloud';

/** Ritorno da AgentCloud: rimanda alle Impostazioni con l'esito in `?agentcloud=`. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const finish = (result: string) => {
    const response = NextResponse.redirect(new URL(`/settings?agentcloud=${result}#agentcloud`, req.nextUrl.origin));
    response.cookies.set(CONNECT_COOKIE, '', { path: '/api/agentcloud', maxAge: 0 });
    return response;
  };

  if (params.get('error')) return finish('denied');

  const verifier = req.cookies.get(CONNECT_COOKIE)?.value;
  const email = verifyConnect(params.get('state'), verifier);
  if (!email) return finish('expired');

  const code = params.get('code');
  const account = code ? await exchangeCode(code, verifier!) : null;
  if (!account) return finish('error');

  if (await saveConnection(email, account.key, account.email)) return finish('connected');
  // Una chiave che non possiamo salvare non deve restare attiva.
  await revokeKey(account.key);
  return finish('error');
}
