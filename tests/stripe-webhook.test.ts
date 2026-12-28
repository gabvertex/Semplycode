import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { NextRequest } from 'next/server';
import Stripe from 'stripe';
import { POST } from '../src/app/api/webhooks/stripe/route';
import { planChangeFlow } from '../src/lib/stripe';

test('la fine di un vecchio abbonamento non toglie il piano attuale', async () => {
  const user: Record<string, unknown> = { id: 'u1', email: 'a@b.it', plan: 'pro', stripe_customer_id: 'cus_1', subscription_id: 'sub_pro' };
  // Finto PostgREST con un solo utente.
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.method === 'PATCH') Object.assign(user, JSON.parse(body));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(user));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
  process.env.STRIPE_SECRET_KEY = 'sk_test_finta';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_finta';

  const send = async (type: string, subscription: object) => {
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: { customer: 'cus_1', ...subscription } } });
    const signature = new Stripe('sk_test_finta').webhooks.generateTestHeaderString({ payload, secret: 'whsec_finta' });
    const res = await POST(new NextRequest('http://x/api/webhooks/stripe', { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }));
    assert.equal(res.status, 200);
  };

  await send('customer.subscription.updated', { id: 'sub_starter', status: 'active', metadata: { planId: 'starter' } });
  await send('customer.subscription.deleted', { id: 'sub_starter' });
  assert.equal(user.plan, 'pro');

  // Cambio dal portale: vale il prezzo, i metadata restano quelli del primo acquisto.
  const annual = { unit_amount: 4788, currency: 'eur', recurring: { interval: 'year' } };
  await send('customer.subscription.updated', { id: 'sub_pro', status: 'active', metadata: { planId: 'pro' }, items: { data: [{ price: annual }] } });
  assert.equal(user.plan, 'starter');

  await send('customer.subscription.deleted', { id: 'sub_pro' });
  assert.equal(user.plan, 'free');
  assert.equal(user.subscription_id, null);
  server.closeAllConnections();
  server.close();
});

test('il cambio piano modifica l’abbonamento esistente', () => {
  const sub = (over = {}) =>
    ({ id: 'sub_1', status: 'active', items: { data: [{ id: 'si_1', price: { id: 'price_starter' } }] }, ...over }) as unknown as Stripe.Subscription;
  const flow = (...open: Stripe.Subscription[]) => planChangeFlow(open, 'price_pro', 'http://x/settings');

  assert.deepEqual(flow(sub())?.subscription_update_confirm, {
    subscription: 'sub_1',
    items: [{ id: 'si_1', price: 'price_pro', quantity: 1 }],
  });
  assert.equal(planChangeFlow([sub()], 'price_starter', 'http://x/settings'), undefined);
  assert.equal(flow(sub({ status: 'past_due' })), undefined);
  assert.equal(flow(sub({ cancel_at_period_end: true })), undefined);
  assert.equal(flow(sub(), sub({ id: 'sub_2' })), undefined);
});
