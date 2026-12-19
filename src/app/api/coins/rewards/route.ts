import { NextResponse } from 'next/server';
import { getCoinRewardProducts } from '@/lib/db';
import { getTrustedPricingInfo } from '@/lib/products';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rewards = await getCoinRewardProducts();
    const activeProducts = await getTrustedPricingInfo(rewards.map((reward) => reward.productCode));
    return NextResponse.json(
      { rewards: rewards.filter((reward) => activeProducts.has(reward.productCode)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    logger.error('API', 'GET /api/coins/rewards - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Could not load redeemable products.' }, { status: 500 });
  }
}
