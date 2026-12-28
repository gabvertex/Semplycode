import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { addUserTokens } from '../src/lib/supabase/db';

test('le richieste parallele contano tutte nei crediti del mese', async () => {
  const user = { id: 'u1', tokens_used_month: 100, tokens_period_start: new Date().toISOString() };
  // Finto PostgREST: l'update passa solo se il filtro sul totale corrisponde ancora.
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.setHeader('content-type', 'application/json');
    if (req.method === 'GET') return res.end(JSON.stringify(user));
    const expected = new URL(req.url!, 'http://x').searchParams.get('tokens_used_month');
    if (expected !== `eq.${user.tokens_used_month}`) return res.end('[]');
    Object.assign(user, JSON.parse(body));
    res.end(JSON.stringify([{ id: user.id }]));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';

  await Promise.all([10, 20, 30, 40].map((n) => addUserTokens('a@b.it', n)));
  assert.equal(user.tokens_used_month, 200);

  user.tokens_period_start = '2020-01-01T00:00:00Z';
  await addUserTokens('a@b.it', 5);
  assert.equal(user.tokens_used_month, 5);
  server.closeAllConnections();
  server.close();
});
