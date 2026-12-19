import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { updateCoinRewardProduct } from '@/lib/db';
import { getTrustedPricingInfo } from '@/lib/products';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
const MAX_COIN_COST = 2_147_483_647;
type Ctx = { params: Promise<{ productCode: string }> };

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const auth = await requireRole('admin');
  if ('response' in auth) return auth.response;

  try {
    const { productCode } = await ctx.params;
    const body = await request.json();
    const values: { coinCost?: number; active?: boolean } = {};
    if (body?.coinCost !== undefined) {
      const coinCost = Number(body.coinCost);
      if (!Number.isSafeInteger(coinCost) || coinCost < 1 || coinCost > MAX_COIN_COST) {
        return NextResponse.json({ success: false, error: 'Coin cost must be a positive whole number.' }, { status: 400 });
      }
      values.coinCost = coinCost;
    }
    if (body?.active !== undefined) {
      if (typeof body.active !== 'boolean') {
        return NextResponse.json({ success: false, error: 'Active must be true or false.' }, { status: 400 });
      }
      values.active = body.active;
    }
    if (values.coinCost === undefined && values.active === undefined) {
      return NextResponse.json({ success: false, error: 'Set a coin cost or availability.' }, { status: 400 });
    }
    if (values.active === true && !(await getTrustedPricingInfo([productCode])).has(productCode)) {
      return NextResponse.json({ success: false, error: 'This product is no longer active in the catalog.' }, { status: 404 });
    }

    const updated = await updateCoinRewardProduct(productCode, values);
    if (!updated) return NextResponse.json({ success: false, error: 'Coin reward not found.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('API', 'PATCH /admin/api/coins/rewards/[productCode] - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Could not update this coin reward.' }, { status: 500 });
  }
}
