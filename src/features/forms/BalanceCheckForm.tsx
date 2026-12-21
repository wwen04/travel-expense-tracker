import { Banknote, Plus, Smartphone, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { deleteBalanceCheck, saveBalanceCheck } from '@/db';
import {
  formatMoney,
  fromMinor,
  parseAmountInput,
  type BalanceCheck,
  type TripData,
} from '@/domain';
import { todayISO } from '@/lib/dates';

interface BalanceCheckFormProps {
  tripData: TripData;
  existing?: BalanceCheck;
  initialWalletId?: string;
  prefillExpected?: boolean;
  onDone: () => void;
  onCreateWallet?: () => void;
}

function computeExpectedAtDate(tripData: TripData, walletId: string, date: string): number {
  const wallet = tripData.wallets.find((w) => w.id === walletId);
  if (!wallet) return 0;
  let funded = 0;
  let convertedBack = 0;
  for (const t of tripData.transfers) {
    if (t.walletId === wallet.id && t.date <= date) {
      if (t.type === 'fund') funded += t.localAmount;
      else convertedBack += t.localAmount;
    }
  }
  let spent = 0;
  for (const e of tripData.expenses) {
    if (
      e.paidBy === 'me' &&
      e.payment?.method === 'wallet' &&
      e.payment.walletId === wallet.id &&
      e.date <= date
    ) {
      spent += e.payment.total;
    }
  }
  return wallet.openingBalance + funded - convertedBack - spent;
}

export function BalanceCheckForm({
  tripData,
  existing,
  initialWalletId,
  prefillExpected = false,
  onDone,
  onCreateWallet,
}: BalanceCheckFormProps) {
  const { trip, wallets } = tripData;
  const { showToast } = useToast();

  const defaultWalletId = existing?.walletId ?? initialWalletId ?? wallets[0]?.id ?? '';
  const defaultDate = existing?.date ?? todayISO();

  const [walletId, setWalletId] = useState(defaultWalletId);
  const [date, setDate] = useState(defaultDate);
  const selectedWallet = wallets.find((w) => w.id === walletId);

  const [countedText, setCountedText] = useState<string>(() => {
    if (existing) {
      const w = wallets.find((item) => item.id === existing.walletId);
      return fromMinor(existing.counted, w?.currency ?? 'VND').toString();
    }
    if (prefillExpected && defaultWalletId) {
      const w = wallets.find((item) => item.id === defaultWalletId);
      if (w) {
        const exp = Math.max(0, computeExpectedAtDate(tripData, w.id, defaultDate));
        return fromMinor(exp, w.currency).toString();
      }
    }
    return '';
  });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const expectedAtDate = useMemo(
    () => (selectedWallet ? computeExpectedAtDate(tripData, selectedWallet.id, date) : 0),
    [tripData, selectedWallet, date],
  );

  const parsedCounted = selectedWallet
    ? parseAmountInput(countedText, selectedWallet.currency)
    : null;
  const unloggedDiff = parsedCounted !== null ? expectedAtDate - parsedCounted : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedWallet) {
      showToast('Create a wallet first', 'error');
      return;
    }
    if (parsedCounted === null || parsedCounted < 0) {
      showToast('Enter a valid non-negative counted amount (e.g. 280k or 0)', 'error');
      return;
    }

    await saveBalanceCheck({
      id: existing?.id,
      createdAt: existing?.createdAt,
      tripId: trip.id,
      walletId: selectedWallet.id,
      date,
      counted: parsedCounted,
    });

    showToast(existing ? 'Balance check updated' : 'Balance check saved', 'success');
    onDone();
  }

  async function handleDelete() {
    if (!existing) return;
    await deleteBalanceCheck(existing.id);
    setConfirmDelete(false);
    showToast('Balance check deleted');
    onDone();
  }

  if (wallets.length === 0) {
    return (
      <div className="space-y-4 text-center py-4">
        <p className="text-sm text-muted-foreground">
          You don&apos;t have any cash or app wallets in this trip yet.
        </p>
        {onCreateWallet && (
          <Button onClick={onCreateWallet}>
            <Plus className="w-4 h-4" />
            New Wallet
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Count what&apos;s left in your pocket or app. Any gap between expected and counted becomes{' '}
          <strong className="text-foreground">Unlogged Cash</strong>.
        </p>

        {/* Wallet Chips + Date */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {wallets.map((w) => {
              const selected = w.id === walletId;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletId(w.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                    selected
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-subtle text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {w.kind === 'cash' ? (
                    <Banknote className="w-3.5 h-3.5" />
                  ) : (
                    <Smartphone className="w-3.5 h-3.5" />
                  )}
                  <span>{w.name}</span>
                </button>
              );
            })}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-3 rounded-2xl bg-subtle text-xs font-money outline-none"
            />
          </div>
        </div>

        {selectedWallet && (
          <>
            {/* Hero Centered Counted Input */}
            <div className="rounded-[24px] bg-subtle/70 border border-border px-4 py-4 text-center space-y-2">
              <label
                htmlFor="balance-check-counted"
                className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
              >
                Counted in Hand ({selectedWallet.currency})
              </label>
              <div className="flex items-center justify-center gap-2">
                <input
                  id="balance-check-counted"
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0"
                  value={countedText}
                  onChange={(e) => setCountedText(e.target.value)}
                  className="w-44 text-center bg-transparent font-amount text-3xl font-extrabold tracking-tight outline-none placeholder:text-muted-foreground/40"
                />
                <span className="px-2.5 py-1 rounded-xl bg-surface border border-border text-xs font-money font-bold">
                  {selectedWallet.currency}
                </span>
              </div>
              {expectedAtDate >= 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCountedText(fromMinor(expectedAtDate, selectedWallet.currency).toString())
                  }
                  className="px-3 py-1 rounded-full bg-primary-soft text-primary text-[11px] font-bold font-money active:scale-95 transition-transform cursor-pointer"
                >
                  Use expected (
                  {formatMoney(expectedAtDate, selectedWallet.currency, {
                    showCode: false,
                    compact: true,
                  })}
                  )
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-subtle p-3.5 space-y-1.5 text-xs font-money">
              <div className="flex justify-between">
                <span className="font-sans text-muted-foreground">App expected (≤ {date})</span>
                <span className="font-bold">
                  {formatMoney(expectedAtDate, selectedWallet.currency)}
                </span>
              </div>
              {parsedCounted !== null && (
                <>
                  <div className="flex justify-between">
                    <span className="font-sans text-muted-foreground">You counted</span>
                    <span className="font-bold">
                      {formatMoney(parsedCounted, selectedWallet.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-border font-extrabold text-warn">
                    <span className="font-sans">→ Unlogged Cash</span>
                    <span>{formatMoney(unloggedDiff ?? 0, selectedWallet.currency)}</span>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        <div className="flex items-center gap-2 pt-1">
          {existing && (
            <Button
              variant="danger"
              size="lg"
              aria-label="Delete balance check"
              onClick={() => setConfirmDelete(true)}
              className="px-4"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1">
            {existing ? 'Save Check' : 'Save Balance Check'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete balance check?"
        description="Delete this balance check? Wallet unlogged cash will recalculate from any earlier check."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}
