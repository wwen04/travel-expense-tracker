import { Trash2 } from 'lucide-react';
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
  onDone: () => void;
  onSwitchToExchange?: () => void;
}

export function BalanceCheckForm({
  tripData,
  existing,
  initialWalletId,
  onDone,
  onSwitchToExchange,
}: BalanceCheckFormProps) {
  const { trip, wallets, transfers, expenses } = tripData;
  const { showToast } = useToast();

  const [walletId, setWalletId] = useState(
    existing?.walletId ?? initialWalletId ?? wallets[0]?.id ?? '',
  );
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const selectedWallet = wallets.find((w) => w.id === walletId);

  const [countedText, setCountedText] = useState<string>(() => {
    if (!existing) return '';
    const w = wallets.find((item) => item.id === existing.walletId);
    return fromMinor(existing.counted, w?.currency ?? 'VND').toString();
  });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const expectedAtDate = useMemo(() => {
    if (!selectedWallet) return 0;
    let funded = 0;
    let convertedBack = 0;
    for (const t of transfers) {
      if (t.walletId === selectedWallet.id && t.date <= date) {
        if (t.type === 'fund') funded += t.localAmount;
        else convertedBack += t.localAmount;
      }
    }
    let spent = 0;
    for (const e of expenses) {
      if (
        e.paidBy === 'me' &&
        e.payment?.method === 'wallet' &&
        e.payment.walletId === selectedWallet.id &&
        e.date <= date
      ) {
        spent += e.payment.total;
      }
    }
    return selectedWallet.openingBalance + funded - convertedBack - spent;
  }, [selectedWallet, transfers, expenses, date]);

  const parsedCounted = selectedWallet ? parseAmountInput(countedText, selectedWallet.currency) : null;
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
        {onSwitchToExchange && (
          <Button onClick={onSwitchToExchange}>Create a Wallet / Exchange First</Button>
        )}
      </div>
    );
  }

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Count what&apos;s left in your pocket or app. Any gap between expected and counted becomes{' '}
          <strong className="text-foreground">Unlogged Cash</strong>.
        </p>

        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-3 space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Wallet</label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-subtle text-sm font-semibold outline-none"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.kind === 'cash' ? '💵' : '📱'} {w.name} ({w.currency})
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-2.5 rounded-xl bg-subtle text-xs font-money outline-none"
            />
          </div>
        </div>

        {selectedWallet && (
          <>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                Amount Counted in Hand ({selectedWallet.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="e.g. 280k or 0"
                value={countedText}
                onChange={(e) => setCountedText(e.target.value)}
                className="w-full h-12 px-3 rounded-xl bg-subtle font-money text-base font-bold outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="rounded-2xl bg-subtle p-3.5 space-y-1.5 text-xs font-money">
              <div className="flex justify-between">
                <span className="font-sans text-muted-foreground">App expected (≤ {date})</span>
                <span className="font-semibold">
                  {formatMoney(expectedAtDate, selectedWallet.currency)}
                </span>
              </div>
              {parsedCounted !== null && (
                <>
                  <div className="flex justify-between">
                    <span className="font-sans text-muted-foreground">You counted</span>
                    <span className="font-semibold">
                      {formatMoney(parsedCounted, selectedWallet.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-border font-bold text-warn">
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
