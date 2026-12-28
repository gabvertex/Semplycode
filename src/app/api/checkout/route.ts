import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getVerifiedEmail } from '@/lib/supabase/server';
import { findUserByEmail, updateUser } from '@/lib/supabase/db';
import { getOrCreatePrice, getPortalConfiguration, getSiteUrl, getStripe, PLANS, planChangeFlow } from '@/lib/stripe';
import { reqLang } from '@/lib/serverLang';

// Alias: i priceId del frontend puntano al piano corrispondente.
const PRICE_ALIASES: Record<string, string> = {
  'price_1Rx1kF9ddZe187yvStarterPlan123': 'starter',
  'price_1Rx1kF9ddZe187yvProPlan123': 'pro',
};

function resolvePlan(priceId?: string, planId?: string, interval?: string): string {
  let base = (priceId && PRICE_ALIASES[priceId]) || planId || priceId || 'starter';
  base = base.replace(/_annual$/, '');
  if (interval === 'year') {
    return `${base}_annual`;
  }
  return base;
}

export async function POST(req: NextRequest) {
  try {
    const email = await getVerifiedEmail();
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { priceId, planId, interval } = await req.json();

    if (!priceId && !planId) {
      return NextResponse.json({ error: 'Missing priceId or planId' }, { status: 400 });
    }

    const planKey = resolvePlan(priceId, planId, interval);
    if (!PLANS[planKey]) {
      return NextResponse.json({ error: 'Piano non acquistabile online' }, { status: 400 });
    }
    const price = await getOrCreatePrice(planKey);
    const basePlan = planKey.replace(/_annual$/, '');

    let customerId: string | null = null;
    let customerEmail = email;
    let userId = 'guest';

    const user = await findUserByEmail(email);
    if (user) {
      userId = user.id;
      if (user.stripe_customer_id) {
        customerId = user.stripe_customer_id;
      } else {
        const customer = await getStripe().customers.create({
          email: user.email,
          metadata: { userId },
        });
        customerId = customer.id;
        await updateUser(email, { stripe_customer_id: customer.id });
      }
      customerEmail = user.email;
    }

    const siteUrl = getSiteUrl(req);

    // Chi è già abbonato cambia piano sull'abbonamento che ha: un nuovo checkout
    // ne aprirebbe un secondo e gli addebiterebbe entrambi.
    if (user?.stripe_customer_id) {
      const { data } = await getStripe().subscriptions.list({ customer: user.stripe_customer_id, limit: 100 });
      const open = data.filter((s) => s.status !== 'incomplete');
      if (open.length) {
        const portal = await getStripe().billingPortal.sessions.create({
          customer: user.stripe_customer_id,
          configuration: await getPortalConfiguration(),
          locale: reqLang(req),
          return_url: `${siteUrl}/settings`,
          flow_data: planChangeFlow(open, price.id, `${siteUrl}/settings`),
        });
        return NextResponse.json({ url: portal.url });
      }
    }

    const sessionConfig: Stripe.Checkout.SessionCreateParams = {
      line_items: [
        {
          price: price.id,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url: `${siteUrl}/dashboard?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/pricing?canceled=true`,
      metadata: {
        planId: basePlan,
        billingInterval: interval === 'year' ? 'year' : 'month',
        userId: userId || 'guest',
      },
      // Il planId serve al webhook customer.subscription.updated per ripristinare
      // il piano quando Stripe invia eventi di subscription (rinnovi, cambi).
      subscription_data: {
        metadata: {
          planId: basePlan,
          billingInterval: interval === 'year' ? 'year' : 'month',
        },
      },
    };

    if (customerId) {
      sessionConfig.customer = customerId;
    } else if (customerEmail) {
      sessionConfig.customer_email = customerEmail;
    }

    const session = await getStripe().checkout.sessions.create(sessionConfig);

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (err) {
    console.error('Stripe Checkout Error:', err);
    const error = err as Error;
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
