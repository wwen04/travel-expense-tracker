import { Banknote, Plus, Smartphone, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { deleteTransfer, saveTransfer } from '@/db';
import {
  formatSGD,
  fromMinor,
  parseAmountInput,
  parsePositiveDecimal,
  toSGD,
  type Account,
  type HomeCurrency,
  type Transfer,
  type TripData,
} from '@/domain';
import { todayISO } from '@/lib/dates';

interface TransferFormProps {
  tripData: TripData;
  accounts: Account[];
  existing?: Transfer;
  initialWalletId?: string;
  initialType?: 'fund' | 'convertBack';
  onCreateWallet?: () => void;
  onDone: () => void;
}

export function TransferForm({
  tripData,
  accounts,
  existing,
  initialWalletId,
  initialType,
  onCreateWallet,
  onDone,
}: TransferFormProps) {
  const { trip, wallets } = tripData;
  const { showToast } = useToast();
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);

  const [type, setType] = useState<'fund' | 'convertBack'>(
    existing?.type ?? initialType ?? 'fund',
  );
  const [walletId, setWalletId] = useState<string>(
    existing?.walletId ?? initialWalletId ?? wallets[0]?.id ?? '',
  );

  const [homeCurrency, setHomeCurrency] = useState<HomeCurrency>(existing?.homeCurrency ?? 'MYR');
  const [homeText, setHomeText] = useState<string>(() =>
    existing ? fromMinor(existing.homeAmount, existing.homeCurrency).toString() : '',
  );
  const [localText, setLocalText] = useState<string>(() => {
    if (!existing) return '';
    const w = wallets.find((item) => item.id === existing.walletId);
    return fromMinor(existing.localAmount, w?.currency ?? 'VND').toString();
  });
  const [accountId, setAccountId] = useState<string>(existing?.accountId ?? '');
  const [rateOverride, setRateOverride] = useState<string>(existing?.rateOverride ?? '');
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [note, setNote] = useState(existing?.note ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const effectiveWalletId = wallets.some((w) => w.id === walletId)
    ? walletId
    : (wallets[0]?.id ?? '');
  const selectedWallet = wallets.find((w) => w.id === effectiveWalletId);
  const targetCurrency = selectedWallet?.currency ?? trip.defaultCurrency ?? 'VND';

  const parsedHome = parseAmountInput(homeText, homeCurrency);
  const parsedLocal = parseAmountInput(localText, targetCurrency);

  const previewSGD = useMemo(() => {
    if (parsedHome === null || parsedHome <= 0) return null;
    const res = toSGD(parsedHome, homeCurrency, trip.rates, rateOverride.trim() || undefined);
    return res.missingRate ? null : res.sgd;
  }, [parsedHome, homeCurrency, trip.rates, rateOverride]);

  const impliedRate = useMemo(() => {
    if (!previewSGD || previewSGD.lte(0) || parsedLocal === null || parsedLocal <= 0) return null;
    return fromMinor(parsedLocal, targetCurrency).div(previewSGD);
  }, [previewSGD, parsedLocal, targetCurrency]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!effectiveWalletId) {
      showToast('Create a wallet first', 'error');
      return;
    }
    if (parsedHome === null || parsedHome <= 0) {
      showToast(`Enter a positive ${homeCurrency} amount`, 'error');
      return;
    }
    if (parsedLocal === null || parsedLocal <= 0) {
      showToast(`Enter a positive ${targetCurrency} amount`, 'error');
      return;
    }
    if (rateOverride.trim() && !parsePositiveDecimal(rateOverride)) {
      showToast('Rate override must be a positive number', 'error');
      return;
    }

    await saveTransfer({
      id: existing?.id,
      createdAt: existing?.createdAt,
      tripId: trip.id,
      walletId: effectiveWalletId,
      date,
      type,
      homeAmount: parsedHome,
      homeCurrency,
      localAmount: parsedLocal,
      accountId: accountId || undefined,
      rateOverride: rateOverride.trim() || undefined,
      note: note.trim() || undefined,
    });

    showToast(
      existing ? 'Transfer updated' : type === 'fund' ? 'Exchange saved' : 'Convert-back saved',
      'success',
    );
    onDone();
  }

  async function handleDelete() {
    if (!existing) return;
    await deleteTransfer(existing.id);
    setConfirmDelete(false);
    showToast('Transfer deleted');
    onDone();
  }

  if (!existing && wallets.length === 0) {
    return (
      <div className="space-y-4 text-center py-4">
        <div className="w-12 h-12 rounded-2xl bg-primary-soft text-primary flex items-center justify-center mx-auto">
          <Banknote className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <div className="text-sm font-extrabold">No wallets in this trip yet</div>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            Create a cash pocket or multi-currency app wallet first, then record your exchange into
            it.
          </p>
        </div>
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
        {/* Fund vs Convert Back */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-subtle text-xs font-bold">
          <button
            type="button"
            onClick={() => setType('fund')}
            className={`py-2 rounded-xl transition-all cursor-pointer ${
              type === 'fund'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Top Up / Exchange (Out)
          </button>
          <button
            type="button"
            onClick={() => setType('convertBack')}
            className={`py-2 rounded-xl transition-all cursor-pointer ${
              type === 'convertBack'
                ? 'bg-owed-soft text-owed shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Convert Back (In)
          </button>
        </div>

        {/* Wallet Picker Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-muted-foreground">Wallet</label>
            {!existing && onCreateWallet && (
              <button
                type="button"
                onClick={onCreateWallet}
                className="text-xs font-bold text-primary inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Wallet
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {wallets.map((w) => {
              const selected = w.id === effectiveWalletId;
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
                  <span className="font-money text-[10px] opacity-80">({w.currency})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Home & Local Amount Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-subtle space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <label className="text-[11px] font-bold text-muted-foreground">
                {type === 'fund' ? 'Paid' : 'Got Back'}
              </label>
              <div className="flex gap-1 text-[10px] font-money font-bold">
                {(['MYR', 'SGD'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setHomeCurrency(c)}
                    className={`px-1.5 py-0.5 rounded-lg cursor-pointer transition-colors ${
                      homeCurrency === c
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface text-muted-foreground'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              inputMode="decimal"
              required
              placeholder={homeCurrency === 'MYR' ? '600' : '100'}
              value={homeText}
              onChange={(e) => setHomeText(e.target.value)}
              className="w-full bg-transparent font-amount text-xl font-extrabold outline-none"
            />
          </div>

          <div className="p-3 rounded-2xl bg-subtle space-y-1.5">
            <label className="text-[11px] font-bold text-muted-foreground block">
              {type === 'fund' ? 'Received' : 'Returned'} ({targetCurrency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              placeholder="3.4m, 225k"
              value={localText}
              onChange={(e) => setLocalText(e.target.value)}
              className="w-full bg-transparent font-amount text-xl font-extrabold outline-none"
            />
          </div>
        </div>

        {/* Date & Optional Account */}
        <div className="grid grid-cols-2 gap-2.5">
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
          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground">
              Account <span className="font-normal">(opt.)</span>
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full h-10 px-3 rounded-2xl bg-subtle text-xs outline-none"
            >
              <option value="">None</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.billingCurrency})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            placeholder="Note (e.g. Airport changer)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10 px-3.5 rounded-2xl bg-subtle text-xs outline-none"
          />
          {homeCurrency === 'MYR' && (
            <input
              type="text"
              inputMode="decimal"
              placeholder={`MYR rate (default ${trip.rates.MYR ?? '3.30'})`}
              value={rateOverride}
              onChange={(e) => setRateOverride(e.target.value)}
              className="h-10 px-3.5 rounded-2xl bg-subtle text-xs font-money outline-none"
            />
          )}
        </div>

        {/* Live Implied Rate Preview */}
        {previewSGD && (
          <div className="rounded-2xl bg-subtle p-3.5 space-y-1 text-xs font-money">
            <div className="flex justify-between">
              <span className="font-sans text-muted-foreground">Wallet Funding Impact</span>
              <span className={`font-bold ${type === 'convertBack' ? 'text-owed' : ''}`}>
                {type === 'fund' ? '+' : '−'}
                {formatSGD(previewSGD)}
              </span>
            </div>
            {impliedRate && (
              <div className="flex justify-between">
                <span className="font-sans text-muted-foreground">Implied Rate</span>
                <span className="font-bold">
                  1 SGD = {impliedRate.toFixed(impliedRate.gte(100) ? 0 : 3)} {targetCurrency}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {existing && (
            <Button
              variant="danger"
              size="lg"
              aria-label="Delete transfer"
              onClick={() => setConfirmDelete(true)}
              className="px-4"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1">
            {existing
              ? 'Save Transfer'
              : type === 'fund'
                ? 'Save Exchange'
                : 'Save Convert-Back'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete transfer?"
        description="Delete this wallet transfer? Wallet effective rates and totals will recalculate automatically."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}
