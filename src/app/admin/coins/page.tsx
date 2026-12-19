import { requireAdminPage } from '@/lib/auth';
import { getAllCoinBalancesForAdmin } from '@/lib/db';
import { CoinsLookupClient } from './CoinsLookupClient';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminCoinsPage() {
  await requireAdminPage();
  const balances = await getAllCoinBalancesForAdmin();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-brand-charcoal">Coins</h1>
        <p className="text-brand-slate text-sm">
          {balances.length} customer{balances.length !== 1 ? 's' : ''} with a coin balance. Search by email or phone to view full history or make a correction.
        </p>
        <Link href="/admin/coins/rewards" className="mt-3 inline-flex rounded-xl bg-primary-50 px-4 py-2 text-sm font-semibold text-brand-primary hover:bg-primary-100">
          Manage redeemable products and requests
        </Link>
      </div>

      <CoinsLookupClient initialBalances={balances} />
    </div>
  );
}
