import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { saveCoinRewardProduct } from '@/lib/db';
import { getProductsFromCategoryTables } from '@/lib/products';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
const MAX_COIN_COST = 2_147_483_647;

export async function POST(request: NextRequest) {
  const auth = await requireRole('admin');
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json();
    const productCode = typeof body?.productCode === 'string' ? body.productCode.trim() : '';
    const coinCost = Number(body?.coinCost);
    if (!productCode || productCode.length > 64) {
      return NextResponse.json({ success: false, error: 'Choose a valid product.' }, { status: 400 });
    }
    if (!Number.isSafeInteger(coinCost) || coinCost < 1 || coinCost > MAX_COIN_COST) {
      return NextResponse.json({ success: false, error: 'Coin cost must be a positive whole number.' }, { status: 400 });
    }

    const { products } = await getProductsFromCategoryTables({ search: productCode, limit: 500, includeInactive: true });
    const product = products.find((item) => (item.productCode || item.id) === productCode);
    if (!product || product.status !== 'active') {
      return NextResponse.json({ success: false, error: 'Select an active catalog product.' }, { status: 404 });
    }

    await saveCoinRewardProduct({
      productCode,
      productName: product.name,
      imageUrl: product.imageUrl,
      coinCost,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('API', 'POST /admin/api/coins/rewards - unhandled error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Could not save this coin reward.' }, { status: 500 });
  }
}
