import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, unauthorizedResponse } from '@/lib/api-auth';
import { CONNECT_COOKIE, CONNECT_TTL_SECONDS, createConnect } from '@/lib/agentcloud';

/** Avvia il collegamento: restituisce la pagina di consenso di AgentCloud. */
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return unauthorizedResponse();

  const { url, verifier } = createConnect(user.email);
  const response = NextResponse.json({ url });
  response.cookies.set(CONNECT_COOKIE, verifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    // `lax`: il cookie viaggia nel ritorno da AgentCloud, che è una navigazione GET.
    sameSite: 'lax',
    path: '/api/agentcloud',
    maxAge: CONNECT_TTL_SECONDS,
  });
  return response;
}
