import type { NextRequest } from 'next/server';
import Stripe from 'stripe';

let stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error('STRIPE_SECRET_KEY non configurata');
    }
    stripe = new Stripe(key);
  }
  return stripe;
}

export function getSiteUrl(req: NextRequest): string {
  const forwardedHost = req.headers.get('x-forwarded-host');
  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;
  const host = req.headers.get('host');
  if (host && !host.includes('localhost')) return `${forwardedProto}://${host}`;
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (envUrl && !envUrl.includes('localhost')) return envUrl.replace(/\/$/, '');
  const origin = req.headers.get('origin');
  if (origin && !origin.includes('localhost')) return origin;
  return 'https://semplycode.vercel.app';
}

// I prezzi sono in centesimi e allineati a quelli mostrati nella UI (/pricing).
// Supporta sia l'intervallo mensile che annuale (con sconto annuale).
// Enterprise/Team non è acquistabile qui: è su lista d'attesa e il suo
// budget è illimitato, quindi va attivato a mano dopo un accordo.
export const PLANS: Record<string, { productName: string; amount: number; currency: string; interval: 'month' | 'year' }> = {
  starter: { productName: 'Semplycode Starter', amount: 499, currency: 'eur', interval: 'month' },
  starter_annual: { productName: 'Semplycode Starter (Annuale)', amount: 4788, currency: 'eur', interval: 'year' },
  pro: { productName: 'Semplycode Pro', amount: 799, currency: 'eur', interval: 'month' },
  pro_annual: { productName: 'Semplycode Pro (Annuale)', amount: 7668, currency: 'eur', interval: 'year' },
};

/** Il piano di un prezzo Stripe: dopo un cambio dal portale i metadata dell'abbonamento restano quelli vecchi. */
export function planFromPrice(price?: Stripe.Price | null): string | undefined {
  const key = Object.keys(PLANS).find(
    (k) =>
      PLANS[k].amount === price?.unit_amount &&
      PLANS[k].currency === price.currency &&
      PLANS[k].interval === price.recurring?.interval,
  );
  return key?.replace(/_annual$/, '');
}

export async function getOrCreatePrice(planKey: string): Promise<Stripe.Price> {
  const plan = PLANS[planKey];
  if (!plan) {
    throw new Error(`Piano sconosciuto: ${planKey}`);
  }

  const stripe = getStripe();

  // 1) Cerca un prezzo esistente per prodotto + importo + valuta + intervallo,
  //    così non si creano prezzi duplicati a ogni checkout.
  const products = await stripe.products.list({ active: true, limit: 100 });
  let product = products.data.find((p) => p.name === plan.productName);

  if (!product) {
    product = await stripe.products.create({
      name: plan.productName,
      description: `Semplycode ${planKey} Plan`,
    });
  }

  const prices = await stripe.prices.list({
    product: product.id,
    active: true,
    limit: 100,
  });
  const existing = prices.data.find(
    (p) =>
      p.unit_amount === plan.amount &&
      p.currency === plan.currency &&
      p.recurring?.interval === plan.interval,
  );
  if (existing) return existing;

  // 2) Nessun prezzo compatibile: creane uno nuovo.
  return stripe.prices.create({
    product: product.id,
    unit_amount: plan.amount,
    currency: plan.currency,
    recurring: { interval: plan.interval },
  });
}

/**
 * Configurazione del portale clienti: disdetta a fine periodo, carta, fatture e
 * cambio fra i nostri piani. Si crea da sola e si ricrea quando cambiano i prezzi.
 */
export async function getPortalConfiguration(): Promise<string> {
  const stripe = getStripe();
  const prices = await Promise.all(Object.keys(PLANS).map(getOrCreatePrice));
  const key = prices.map((p) => p.id).join(',');

  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const existing = data.find((c) => c.metadata?.semplycode_prices === key);
  if (existing) return existing.id;

  const created = await stripe.billingPortal.configurations.create({
    metadata: { semplycode_prices: key },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        proration_behavior: 'always_invoice',
        products: prices.map((p) => ({ product: p.product as string, prices: [p.id] })),
      },
    },
  });
  return created.id;
}

/**
 * Pagina di conferma del cambio piano. undefined = apri il portale normale:
 * il piano è già quello, l'abbonamento va prima sistemato (pagamento fallito,
 * disdetta in corso) o ce n'è più di uno e va scelto quale tenere.
 */
export function planChangeFlow(
  open: Stripe.Subscription[],
  priceId: string,
  returnUrl: string,
): Stripe.BillingPortal.SessionCreateParams.FlowData | undefined {
  const [current] = open;
  const item = current?.items.data[0];
  if (open.length !== 1 || current.items.data.length !== 1 || item.price.id === priceId) return undefined;
  if (current.status !== 'active' || current.cancel_at_period_end || current.cancel_at) return undefined;
  return {
    type: 'subscription_update_confirm',
    subscription_update_confirm: { subscription: current.id, items: [{ id: item.id, price: priceId, quantity: 1 }] },
    after_completion: { type: 'redirect', redirect: { return_url: returnUrl } },
  };
}
