import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedEmail } from '@/lib/supabase/server';
import { findUserByEmail } from '@/lib/supabase/db';
import { getPortalConfiguration, getSiteUrl, getStripe } from '@/lib/stripe';
import { reqLang, tr } from '@/lib/serverLang';

/**
 * Apre il portale clienti di Stripe: disdetta, cambio piano, carta e fatture.
 */
export async function POST(req: NextRequest) {
  const email = await getVerifiedEmail();
  if (!email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const user = await findUserByEmail(email);
    if (!user?.stripe_customer_id) {
      return NextResponse.json(
        { error: tr(req, 'Non troviamo un abbonamento su questo account. Contatta il supporto.', "We can't find a subscription on this account. Contact support.") },
        { status: 404 },
      );
    }

    const session = await getStripe().billingPortal.sessions.create({
      customer: user.stripe_customer_id,
      configuration: await getPortalConfiguration(),
      locale: reqLang(req),
      return_url: `${getSiteUrl(req)}/settings`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error('Stripe portal error:', err);
    return NextResponse.json(
      { error: tr(req, 'Non riusciamo ad aprire la gestione dell’abbonamento. Riprova o contatta il supporto.', "We can't open subscription management. Try again or contact support.") },
      { status: 500 },
    );
  }
}
