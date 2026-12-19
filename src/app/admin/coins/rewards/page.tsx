import Link from 'next/link';
import { requireAdminPage } from '@/lib/auth';
import { getCoinProductRedemptions, getCoinRewardProducts } from '@/lib/db';
import { getProductsFromCategoryTables } from '@/lib/products';
import { CoinRewardsManager } from './CoinRewardsManager';

export const dynamic = 'force-dynamic';

export default async function AdminCoinRewardsPage() {
  await requireAdminPage();
  const [{ products }, rewards, redemptions] = await Promise.all([
    getProductsFromCategoryTables({ limit: 5000, includeInactive: true }),
    getCoinRewardProducts(true),
    getCoinProductRedemptions(),
  ]);
  const activeProducts = products.filter((product) => product.status === 'active');

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/coins" className="text-sm font-semibold text-brand-primary hover:underline">← Coins</Link>
        <h1 className="mt-2 text-2xl font-black text-brand-charcoal">Coin rewards</h1>
      </div>
      <CoinRewardsManager products={activeProducts} rewards={rewards} redemptions={redemptions} />
    </div>
  );
}
