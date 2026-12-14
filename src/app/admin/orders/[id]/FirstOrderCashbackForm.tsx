'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface FirstOrderCashbackFormProps {
  orderId: string;
  amount: number | null | undefined;
  maxAmount: number;
}

export function FirstOrderCashbackForm({ orderId, amount, maxAmount }: FirstOrderCashbackFormProps) {
  const router = useRouter();
  const [value, setValue] = useState(amount == null ? '' : String(amount));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedAmount = Number(value);
    if (!Number.isInteger(parsedAmount) || parsedAmount < 0 || parsedAmount > maxAmount) {
      setError(true);
      setMessage(`Enter a whole amount from ₹0 to ₹${maxAmount}.`);
      return;
    }

    setSaving(true);
    setMessage('');
    try {
      const response = await fetch(`/admin/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstOrderCashback: parsedAmount }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save cashback.');
      setError(false);
      setMessage('Cashback saved. The customer will see it after delivery.');
      router.refresh();
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : 'Failed to save cashback.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card p-6">
      <h3 className="text-lg font-bold text-brand-charcoal">First-order cashback</h3>
      <p className="text-sm text-brand-slate mt-1 mb-4">
        Assign up to ₹{maxAmount}. The customer sees the amount on their order page after delivery.
      </p>
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="block text-xs font-semibold text-brand-graphite mb-1.5">Cashback amount (₹)</span>
          <input
            type="number"
            min={0}
            max={maxAmount}
            step={1}
            required
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="w-40 px-4 py-3 border border-neutral-200 rounded-xl bg-brand-fog text-brand-charcoal text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="btn-primary px-5 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving…' : 'Save cashback'}
        </button>
      </form>
      {message && (
        <p className={`mt-3 text-sm ${error ? 'text-red-700' : 'text-green-700'}`} role="status">
          {message}
        </p>
      )}
    </div>
  );
}
