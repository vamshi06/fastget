import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { hasUserOrderedBefore } from '@/lib/db';
import { FIRST_ORDER_CASHBACK_MAX_RUPEES } from '@/lib/order-pricing';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/**
 * GET /api/orders/first-order-eligibility
 *
 * Whether the logged-in user still qualifies for the first-order cashback
 * offer. Order creation independently rechecks eligibility server-side.
 */
export async function GET() {
  const auth = await requireSession();
  if ('response' in auth) return auth.response;

  try {
    const orderedBefore = await hasUserOrderedBefore(auth.session.userId);
    return NextResponse.json({
      eligible: !orderedBefore,
      cashbackMaxAmount: FIRST_ORDER_CASHBACK_MAX_RUPEES,
    });
  } catch (error) {
    logger.error('API', 'GET /api/orders/first-order-eligibility - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Something went wrong on our end. Please try again in a few moments.' }, { status: 500 });
  }
}
