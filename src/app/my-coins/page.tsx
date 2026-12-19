'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useUser } from '@/components/UserContext';
import { useCart } from '@/components/CartContext';
import { SignInPrompt } from '@/components/SignInPrompt';
import type { CoinTransaction } from '@/types';
import type { CoinRewardProduct } from '@/lib/db';
import { ArrowDownCircle, ArrowUpCircle, ChevronRight, Coins, Gift, Package } from 'lucide-react';

const REASON_LABEL_KEYS: Record<CoinTransaction['reason'], string> = {
  order_delivered: 'coins.reasonOrderDelivered',
  redemption: 'coins.reasonRedemption',
  product_redemption: 'coins.reasonProductRedemption',
  redemption_refund: 'coins.reasonRedemptionRefund',
  admin_adjustment: 'coins.reasonAdminAdjustment',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function GuestCoins() {
  const t = useTranslations('account');
  return (
    <SignInPrompt Icon={Coins} title={t('coins.guestHeading')} subtitle={t('coins.guestSubtitle')} redirect="/my-coins" />
  );
}

export default function MyCoinsPage() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const { currentUser, isLoaded: userIsLoaded } = useUser();
  const { refreshCoinBalance } = useCart();
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [redemptions, setRedemptions] = useState<{
    id: string;
    productName: string;
    coinCost: number;
    status: 'pending' | 'fulfilled' | 'cancelled';
    createdAt: string;
  }[]>([]);
  const [rewards, setRewards] = useState<CoinRewardProduct[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [rewardsLoading, setRewardsLoading] = useState(true);
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [selectedReward, setSelectedReward] = useState<CoinRewardProduct | null>(null);
  const [rewardError, setRewardError] = useState<string | null>(null);
  const [rewardSuccess, setRewardSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    Promise.all([
      fetch('/api/coins/history', { cache: 'no-store' }),
      fetch('/api/coins/rewards', { cache: 'no-store' }),
    ])
      .then(async ([historyResponse, rewardsResponse]) => {
        if (historyResponse.ok) {
          const history = await historyResponse.json();
          setBalance(history.balance ?? 0);
          setTransactions(history.transactions ?? []);
          setRedemptions(history.redemptions ?? []);
        }
        if (rewardsResponse.ok) {
          const data = await rewardsResponse.json();
          setRewards(data.rewards ?? []);
        } else {
          setRewardError(t('coins.rewardsLoadError'));
        }
      })
      .catch(() => setRewardError(t('coins.rewardsLoadError')))
      .finally(() => {
        setLoading(false);
        setRewardsLoading(false);
      });
  }, [currentUser, t]);

  const redeemProduct = async () => {
    if (!selectedReward) return;
    const reward = selectedReward;
    setRedeeming(reward.productCode);
    setRewardError(null);
    setRewardSuccess(null);
    try {
      const response = await fetch('/api/coins/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productCode: reward.productCode, coinCost: reward.coinCost }),
      });
      const data = await response.json();
      if (!response.ok) {
        setRewardError(data.error || t('coins.redeemError'));
        if (typeof data.balance === 'number') setBalance(data.balance);
        return;
      }
      setBalance(data.balance);
      setSelectedReward(null);
      refreshCoinBalance();
      const historyResponse = await fetch('/api/coins/history', { cache: 'no-store' });
      if (historyResponse.ok) {
        const history = await historyResponse.json();
        setBalance(history.balance ?? data.balance);
        setTransactions(history.transactions ?? []);
        setRedemptions(history.redemptions ?? []);
      }
      setRewardSuccess(t('coins.redeemSuccess'));
    } catch {
      setRewardError(t('coins.redeemError'));
    } finally {
      setRedeeming(null);
    }
  };

  if (!userIsLoaded) return null;
  if (!currentUser) return <GuestCoins />;

  const visibleRewards = rewards
    .filter((reward) => reward.productName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => a.coinCost - b.coinCost || a.productName.localeCompare(b.productName));

  return (
    <div className="min-h-screen bg-brand-fog pb-8">
      {/* native-title-dup: the app's top bar has back + title */}
      <div className="native-title-dup flex items-center gap-2 px-4 pt-6 pb-2">
        <Link href="/account" className="text-brand-primary hover:text-brand-dark transition-colors font-medium text-sm">{t('coins.breadcrumbAccount')}</Link>
        <ChevronRight className="w-4 h-4 text-brand-steel" />
        <span className="text-brand-charcoal font-medium text-sm">{t('coins.breadcrumbCoins')}</span>
      </div>

      <div className="relative mx-4 mt-2 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-primary via-brand-primary to-brand-dark p-6 text-white shadow-brand-lg">
        <div aria-hidden="true" className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div aria-hidden="true" className="absolute -bottom-16 right-20 h-36 w-36 rounded-full bg-black/10" />
        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-white/85 text-xs font-semibold uppercase tracking-wide">
              <Coins className="w-4 h-4" />
              {t('coins.balanceLabel')}
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">{t('coins.availableForRewards')}</span>
          </div>
          <p className="mt-2 text-4xl font-black tabular-nums">{balance.toLocaleString('en-IN')}</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85">{t('coins.earnInfo')}</p>
        </div>
      </div>

      <section className="mx-4 mt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <h2 className="text-lg font-black text-brand-charcoal">{t('coins.rewardsTitle')}</h2>
            {!rewardsLoading && rewards.length > 0 && (
              <p className="mt-0.5 text-xs text-brand-slate">
                {t('coins.rewardsCount', { count: visibleRewards.length })}
              </p>
            )}
          </div>
          {rewards.length > 0 && (
            <label className="relative w-full sm:w-64">
              <span className="sr-only">{t('coins.rewardsSearchLabel')}</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('coins.rewardsSearchPlaceholder')}
                className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm text-brand-charcoal shadow-sm outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              />
            </label>
          )}
        </div>
        {rewardError && <p role="alert" className="mb-2 text-sm text-red-600">{rewardError}</p>}
        {rewardSuccess && <p role="status" className="mb-2 text-sm text-green-700">{rewardSuccess}</p>}
        {rewardsLoading ? (
          <div className="rounded-2xl border border-neutral-100 bg-white p-6 text-center text-sm text-brand-slate shadow-sm">
            {tc('loading')}
          </div>
        ) : rewards.length === 0 ? (
          <div className="rounded-2xl border border-neutral-100 bg-white p-8 text-center shadow-sm">
            <Gift className="mx-auto h-8 w-8 text-brand-primary" />
            <p className="mt-2 text-sm font-semibold text-brand-charcoal">{t('coins.noRewards')}</p>
          </div>
        ) : visibleRewards.length === 0 ? (
          <div className="rounded-2xl border border-neutral-100 bg-white p-6 text-center text-sm text-brand-slate shadow-sm">
            {t('coins.rewardsNoMatches')}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleRewards.map((reward) => {
              const shortBy = Math.max(0, reward.coinCost - balance);
              const progress = Math.min(100, Math.round((balance / reward.coinCost) * 100));
              return (
              <article key={reward.productCode} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center gap-3 p-4">
                  {reward.imageUrl ? (
                  <Image src={reward.imageUrl} alt="" width={88} height={88} unoptimized className="h-[72px] w-[72px] shrink-0 rounded-xl bg-brand-fog object-contain p-1" />
                ) : (
                  <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl bg-brand-fog text-brand-steel">
                    <Package className="h-8 w-8" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-2 text-sm font-bold leading-snug text-brand-charcoal">{reward.productName}</h3>
                  <Link href={`/product/${encodeURIComponent(reward.productCode)}`} className="mt-1 inline-block text-xs font-semibold text-brand-primary hover:underline">
                    {t('coins.rewardProductLink')}
                  </Link>
                </div>
                </div>
                <div className="mt-auto border-t border-neutral-100 bg-neutral-50/70 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-1 text-sm font-black text-brand-primary">
                      <Coins className="h-4 w-4" /> {reward.coinCost.toLocaleString('en-IN')} {t('coins.coinsUnit')}
                    </span>
                    {shortBy === 0 ? (
                      <button
                        type="button"
                        disabled={redeeming !== null}
                        onClick={() => setSelectedReward(reward)}
                        className="rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {redeeming === reward.productCode ? t('coins.redeeming') : t('coins.redeem')}
                      </button>
                    ) : (
                      <span className="text-right text-xs font-medium text-brand-slate">
                        {t('coins.shortBy', { count: shortBy })}
                      </span>
                    )}
                  </div>
                  <div
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200"
                    role="progressbar"
                    aria-label={`${reward.productName} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                  >
                    <div className="h-full rounded-full bg-brand-primary transition-all" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </section>

      {redemptions.length > 0 && (
        <section className="mx-4 mt-6">
          <h2 className="mb-2 px-1 text-sm font-bold text-brand-charcoal">{t('coins.redemptionHistoryTitle')}</h2>
          <div className="overflow-hidden rounded-2xl border border-neutral-100 bg-white shadow-sm">
            <div className="divide-y divide-neutral-100">
              {redemptions.map((redemption) => (
                <div key={redemption.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-brand-charcoal">{redemption.productName}</p>
                    <p className="text-xs text-brand-slate">
                      {formatDate(redemption.createdAt)} · {redemption.coinCost.toLocaleString('en-IN')} {t('coins.coinsUnit')}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    redemption.status === 'fulfilled'
                      ? 'bg-green-50 text-green-700'
                      : redemption.status === 'cancelled'
                        ? 'bg-neutral-100 text-brand-slate'
                        : 'bg-amber-50 text-amber-700'
                  }`}>
                    {t(`coins.redemption${redemption.status === 'fulfilled' ? 'Fulfilled' : redemption.status === 'cancelled' ? 'Cancelled' : 'Pending'}`)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="mx-4 mt-4">
        <h2 className="text-sm font-bold text-brand-charcoal mb-2 px-1">{t('coins.historyTitle')}</h2>
        {loading ? (
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 p-6 text-center text-sm text-brand-slate">
            {tc('loading')}
          </div>
        ) : transactions.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 p-6 text-center text-sm text-brand-slate">
            {t('coins.noActivity')}
          </div>
        ) : (
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-neutral-100 divide-y divide-neutral-100">
            {transactions.map((tx) => {
              const isCredit = tx.amount >= 0;
              const Icon = isCredit ? ArrowUpCircle : ArrowDownCircle;
              return (
                <div key={tx.id} className="flex items-center px-4 py-3.5">
                  <Icon className={`w-5 h-5 flex-shrink-0 ${isCredit ? 'text-green-600' : 'text-red-500'}`} />
                  <div className="ml-3 flex-1 min-w-0">
                    <p className="text-sm font-medium text-brand-charcoal truncate">{t(REASON_LABEL_KEYS[tx.reason])}</p>
                    {tx.note && <p className="truncate text-xs text-brand-slate">{tx.note}</p>}
                    <p className="text-xs text-brand-slate">{formatDate(tx.createdAt)}</p>
                  </div>
                  <span className={`text-sm font-bold ${isCredit ? 'text-green-600' : 'text-red-500'}`}>
                    {isCredit ? '+' : ''}{tx.amount}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selectedReward && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-6" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="coin-redeem-title"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2 id="coin-redeem-title" className="text-lg font-black text-brand-charcoal">{t('coins.confirmTitle')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-brand-slate">
              {t('coins.confirmMessage', {
                product: selectedReward.productName,
                count: selectedReward.coinCost.toLocaleString('en-IN'),
                balance: (balance - selectedReward.coinCost).toLocaleString('en-IN'),
              })}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                disabled={redeeming !== null}
                onClick={() => setSelectedReward(null)}
                className="flex-1 rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-brand-charcoal hover:bg-neutral-50 disabled:opacity-50"
              >
                {t('coins.confirmCancel')}
              </button>
              <button
                type="button"
                disabled={redeeming !== null || balance < selectedReward.coinCost}
                onClick={() => void redeemProduct()}
                className="flex-1 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {redeeming ? t('coins.redeeming') : t('coins.confirmRedeem')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
