'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Check, Coins, Package, PackageCheck, Save, Search } from 'lucide-react';
import type { Product } from '@/types';
import type { CoinProductRedemption, CoinRewardProduct } from '@/lib/db';

interface CoinRewardsManagerProps {
  products: Product[];
  rewards: CoinRewardProduct[];
  redemptions: CoinProductRedemption[];
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

export function CoinRewardsManager({ products, rewards, redemptions }: CoinRewardsManagerProps) {
  const router = useRouter();
  const [productCode, setProductCode] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [coinCost, setCoinCost] = useState('');
  const [costs, setCosts] = useState<Record<string, string>>(
    () => Object.fromEntries(rewards.map((reward) => [reward.productCode, String(reward.coinCost)])),
  );
  const [rewardQuery, setRewardQuery] = useState('');
  const [rewardFilter, setRewardFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [requestQuery, setRequestQuery] = useState('');
  const [requestFilter, setRequestFilter] = useState<'all' | 'pending' | 'handled'>('pending');
  const [confirmingCancel, setConfirmingCancel] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setCosts(Object.fromEntries(rewards.map((reward) => [reward.productCode, String(reward.coinCost)])));
  }, [rewards]);

  const send = async (url: string, method: 'POST' | 'PATCH', body: object, key: string) => {
    setBusy(key);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        setError(data.error || 'Could not save your changes.');
        return false;
      }
      setSuccess('Changes saved.');
      setConfirmingCancel(null);
      router.refresh();
      return true;
    } catch {
      setError('Could not reach the server. Please try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const handleAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!productCode) {
      setError('Choose a product first.');
      return;
    }
    if (await send('/admin/api/coins/rewards', 'POST', { productCode, coinCost }, 'add')) {
      setProductCode('');
      setProductQuery('');
      setCoinCost('');
    }
  };

  const handleRedemption = (redemptionId: string, status: 'fulfilled' | 'cancelled') =>
    send('/admin/api/coins/redemptions', 'PATCH', { redemptionId, status }, redemptionId);

  const matchingProducts = products.filter((product) => {
    const code = product.productCode || product.id;
    const searchText = `${product.name} ${product.brand || ''} ${product.categoryName || ''} ${product.category} ${code}`;
    return searchText.toLocaleLowerCase().includes(productQuery.trim().toLocaleLowerCase());
  });
  const visibleCatalogProducts = matchingProducts.slice(0, 40);
  const selectedProduct = products.find((product) => (product.productCode || product.id) === productCode);
  const visibleRewards = rewards.filter((reward) => {
    const matchesQuery = `${reward.productName} ${reward.productCode}`.toLocaleLowerCase().includes(rewardQuery.toLocaleLowerCase());
    const matchesStatus = rewardFilter === 'all' || (rewardFilter === 'active' ? reward.active : !reward.active);
    return matchesQuery && matchesStatus;
  });
  const visibleRedemptions = redemptions.filter((redemption) => {
    const matchesQuery = `${redemption.productName} ${redemption.customerName} ${redemption.phone} ${redemption.email}`
      .toLocaleLowerCase()
      .includes(requestQuery.toLocaleLowerCase());
    const matchesStatus = requestFilter === 'all'
      || (requestFilter === 'pending' ? redemption.status === 'pending' : redemption.status !== 'pending');
    return matchesQuery && matchesStatus;
  });
  const pendingCount = redemptions.filter((redemption) => redemption.status === 'pending').length;
  const activeCount = rewards.filter((reward) => reward.active).length;

  return (
    <div className="space-y-8">
      <section className="card p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-brand-charcoal">Add a redeemable product</h2>
          <p className="text-sm text-brand-slate">Browse product details, select the right item, then set its coin price.</p>
        </div>
        <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-steel" />
            <input
              type="search"
              value={productQuery}
              onChange={(event) => setProductQuery(event.target.value)}
              placeholder="Search by part of a name, brand, category or product code"
              aria-label="Search catalog products"
              className="w-full rounded-xl border border-neutral-200 bg-white py-3 pl-9 pr-3 text-sm text-brand-charcoal shadow-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
            />
        </div>
        <div className="overflow-hidden rounded-xl border border-neutral-200">
          <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50 px-3 py-2">
            <p className="text-xs font-semibold text-brand-charcoal">
              {productQuery.trim() ? `${matchingProducts.length} matching products` : `${products.length} active products`}
            </p>
            <p className="text-[11px] text-brand-slate">Select a product to continue</p>
          </div>
          {products.length === 0 ? (
            <p className="p-4 text-sm text-brand-slate">No active catalog products are available.</p>
          ) : visibleCatalogProducts.length === 0 ? (
            <p className="p-4 text-sm text-brand-slate">No products match that search. Try fewer or different words.</p>
          ) : (
            <div className="max-h-80 divide-y divide-neutral-100 overflow-y-auto">
              {visibleCatalogProducts.map((product) => {
                const code = product.productCode || product.id;
                const selected = productCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setProductCode(code)}
                    className={`flex w-full items-center gap-3 p-3 text-left transition hover:bg-primary-50/60 ${
                      selected ? 'bg-primary-50 ring-2 ring-inset ring-brand-primary/40' : 'bg-white'
                    }`}
                  >
                    {product.imageUrl ? (
                      <Image src={product.imageUrl} alt="" width={64} height={64} unoptimized className="h-14 w-14 shrink-0 rounded-lg border border-neutral-100 bg-white object-contain p-1" />
                    ) : (
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-neutral-100 bg-white text-brand-steel">
                        <Package className="h-6 w-6" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-brand-charcoal">{product.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-brand-slate">
                        {[product.brand, product.categoryName || product.category].filter(Boolean).join(' · ')}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-brand-slate">
                        <span>Code: {code}</span>
                        <span className="font-semibold text-brand-charcoal">Price: ₹{product.price.toLocaleString('en-IN')}</span>
                        <span className={product.stockStatus === 'out' ? 'font-semibold text-red-600' : 'text-green-700'}>
                          {product.stockStatus === 'out'
                            ? 'Out of stock'
                            : product.stockQuantity !== undefined
                              ? `${product.stockQuantity.toLocaleString('en-IN')} in stock`
                              : product.stockStatus === 'low' ? 'Low stock' : 'In stock'}
                        </span>
                      </span>
                    </span>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      selected ? 'border-brand-primary bg-brand-primary text-white' : 'border-neutral-300 bg-white text-transparent'
                    }`}>
                      <Check className="h-4 w-4" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {matchingProducts.length > visibleCatalogProducts.length && (
            <p className="border-t border-neutral-100 bg-neutral-50 px-3 py-2 text-xs text-brand-slate">
              Showing the first {visibleCatalogProducts.length} results. Add more search terms to narrow the list.
            </p>
          )}
        </div>
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
          {selectedProduct && (
            <div className="min-w-[220px] flex-1 rounded-xl border border-green-200 bg-green-50 px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-green-800">Selected product</p>
              <p className="truncate text-sm font-bold text-brand-charcoal">{selectedProduct.name}</p>
              <p className="text-xs text-brand-slate">{selectedProduct.productCode || selectedProduct.id}</p>
            </div>
          )}
          <input
            type="number"
            min={1}
            step={1}
            required
            value={coinCost}
            onChange={(event) => setCoinCost(event.target.value)}
            placeholder="Cost in coins"
            aria-label="Coin price"
            className="w-36 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm text-brand-charcoal"
          />
          <button type="submit" disabled={busy !== null || !productCode || !coinCost} className="btn-primary flex items-center gap-2 px-5 py-2.5 disabled:opacity-50">
            <Coins className="h-4 w-4" /> Add reward
          </button>
        </form>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {success && <p role="status" className="text-sm text-green-700">{success}</p>}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-brand-charcoal">Coin reward products</h2>
            <p className="text-xs text-brand-slate">{activeCount} available · {rewards.length - activeCount} hidden</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['all', 'active', 'inactive'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setRewardFilter(filter)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                  rewardFilter === filter ? 'bg-brand-primary text-white' : 'bg-neutral-100 text-brand-slate hover:bg-neutral-200'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>
        {rewards.length > 0 && (
          <div className="border-b border-neutral-100 px-5 py-3">
            <input
              type="search"
              value={rewardQuery}
              onChange={(event) => setRewardQuery(event.target.value)}
              placeholder="Filter rewards by product or code"
              aria-label="Filter rewards"
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm text-brand-charcoal sm:max-w-sm"
            />
          </div>
        )}
        {rewards.length === 0 ? (
          <p className="p-5 text-sm text-brand-slate">No products have been made redeemable yet.</p>
        ) : visibleRewards.length === 0 ? (
          <p className="p-5 text-sm text-brand-slate">No rewards match these filters.</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {visibleRewards.map((reward) => (
              <div key={reward.productCode} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-brand-charcoal">{reward.productName}</p>
                  <p className="text-xs text-brand-slate">{reward.productCode} · {reward.active ? 'Available' : 'Unavailable'}</p>
                </div>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void send(
                      `/admin/api/coins/rewards/${encodeURIComponent(reward.productCode)}`,
                      'PATCH',
                      { coinCost: costs[reward.productCode] },
                      `cost-${reward.productCode}`,
                    );
                  }}
                >
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    aria-label={`Coin cost for ${reward.productName}`}
                    value={costs[reward.productCode] ?? ''}
                    onChange={(event) => setCosts((current) => ({ ...current, [reward.productCode]: event.target.value }))}
                    className="w-28 rounded-lg border border-neutral-200 px-2.5 py-2 text-sm text-brand-charcoal"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="rounded-lg border border-neutral-200 p-2 text-brand-primary hover:bg-neutral-50 disabled:opacity-50"
                    aria-label={`Save coin cost for ${reward.productName}`}
                  >
                    <Save className="h-4 w-4" />
                  </button>
                </form>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void send(
                    `/admin/api/coins/rewards/${encodeURIComponent(reward.productCode)}`,
                    'PATCH',
                    { active: !reward.active },
                    `active-${reward.productCode}`,
                  )}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                    reward.active
                      ? 'border border-red-200 text-red-700 hover:bg-red-50'
                      : 'border border-green-200 text-green-700 hover:bg-green-50'
                  }`}
                >
                  {reward.active ? 'Remove from rewards' : 'Make available'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-brand-charcoal">
              Redemption requests
              {pendingCount > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-bold text-amber-800">{pendingCount} pending</span>}
            </h2>
            <p className="text-sm text-brand-slate">Fulfill requests or cancel to return the customer’s coins.</p>
          </div>
          <div className="flex gap-2">
            {(['pending', 'handled', 'all'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setRequestFilter(filter)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                  requestFilter === filter ? 'bg-brand-primary text-white' : 'bg-neutral-100 text-brand-slate hover:bg-neutral-200'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>
        <div className="border-b border-neutral-100 px-5 py-3">
          <input
            type="search"
            value={requestQuery}
            onChange={(event) => setRequestQuery(event.target.value)}
            placeholder="Search by customer, product, phone or email"
            aria-label="Search redemption requests"
            className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm text-brand-charcoal"
          />
        </div>
        {redemptions.length === 0 ? (
          <p className="p-5 text-sm text-brand-slate">No redemption requests yet.</p>
        ) : visibleRedemptions.length === 0 ? (
          <p className="p-5 text-sm text-brand-slate">No requests match these filters.</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {visibleRedemptions.map((redemption) => (
              <div key={redemption.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-brand-charcoal">{redemption.productName} · {redemption.coinCost} coins</p>
                  <p className="text-sm text-brand-slate">
                    {redemption.customerName} · <a href={`tel:${redemption.phone}`} className="text-brand-primary hover:underline">{redemption.phone}</a> · {redemption.email}
                  </p>
                  <p className="text-xs text-brand-slate">{formatDate(redemption.createdAt)} · {redemption.status}</p>
                </div>
                {redemption.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleRedemption(redemption.id, 'fulfilled')}
                      className="flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-50"
                    >
                      <PackageCheck className="h-4 w-4" /> Mark fulfilled
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => setConfirmingCancel(redemption.id)}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Cancel & refund
                    </button>
                  </div>
                )}
                {confirmingCancel === redemption.id && (
                  <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 p-3">
                    <p className="text-sm text-red-800">Cancel this request and refund {redemption.coinCost} coins?</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setConfirmingCancel(null)} className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-brand-charcoal">
                        Keep request
                      </button>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void handleRedemption(redemption.id, 'cancelled')}
                        className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Confirm cancellation
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
