import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getCoinProductRedemptions, updateCoinProductRedemption } from '@/lib/db';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole('admin');
  if ('response' in auth) return auth.response;

  try {
    const redemptions = await getCoinProductRedemptions();
    return NextResponse.json({ success: true, redemptions }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('API', 'GET /admin/api/coins/redemptions - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Could not load redemption requests.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole('admin');
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json();
    const redemptionId = typeof body?.redemptionId === 'string' ? body.redemptionId : '';
    const status = body?.status;
    if (!redemptionId || (status !== 'fulfilled' && status !== 'cancelled')) {
      return NextResponse.json({ success: false, error: 'Choose a redemption and a valid action.' }, { status: 400 });
    }

    const updated = await updateCoinProductRedemption(redemptionId, status, auth.session.userId);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'This request is already handled or no longer exists.' }, { status: 409 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('API', 'PATCH /admin/api/coins/redemptions - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Could not update this redemption.' }, { status: 500 });
  }
}
