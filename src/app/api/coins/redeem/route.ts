import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { createCoinProductRedemption, getCoinBalance, getCoinRewardProducts } from '@/lib/db';
import { getTrustedPricingInfo } from '@/lib/products';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await requireSession();
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json();
    const productCode = typeof body?.productCode === 'string' ? body.productCode.trim() : '';
    const expectedCoinCost = Number(body?.coinCost);
    if (!productCode || productCode.length > 64 || !Number.isSafeInteger(expectedCoinCost) || expectedCoinCost < 1) {
      return NextResponse.json({ error: 'Choose a valid product to redeem.' }, { status: 400 });
    }

    const reward = (await getCoinRewardProducts()).find((item) => item.productCode === productCode);
    if (!reward) {
      return NextResponse.json({ error: 'This product is no longer available for coin redemption.' }, { status: 404 });
    }
    if (reward.coinCost !== expectedCoinCost) {
      return NextResponse.json({ error: 'The coin price changed. Refresh the page and try again.' }, { status: 409 });
    }

    const currentProduct = await getTrustedPricingInfo([productCode]);
    if (!currentProduct.has(productCode)) {
      return NextResponse.json({ error: 'This product is no longer available.' }, { status: 409 });
    }

    const redemption = await createCoinProductRedemption(auth.session.userId, productCode, expectedCoinCost);
    if (!redemption) {
      const balance = await getCoinBalance(auth.session.userId);
      if (balance < reward.coinCost) {
        return NextResponse.json({ error: 'You do not have enough coins for this product.', balance }, { status: 409 });
      }
      return NextResponse.json({ error: 'This product is no longer available for coin redemption.' }, { status: 409 });
    }

    return NextResponse.json({ success: true, redemptionId: redemption.id, balance: redemption.balance }, { status: 201 });
  } catch (error) {
    logger.error('API', 'POST /api/coins/redeem - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Could not redeem this product. Please try again.' }, { status: 500 });
  }
}
