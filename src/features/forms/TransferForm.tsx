import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { deleteTransfer, saveTransfer, saveWallet } from '@/db';
import {
  COMMON_CURRENCIES,
  formatSGD,
  fromMinor,
  parseAmountInput,
  parsePositiveDecimal,
  toSGD,
  type Account,
  type CurrencyCode,
  type HomeCurrency,
  type Transfer,
  type TripData,
  type Wallet,
} from '@/domain';
import { todayISO } from '@/lib/dates';

interface TransferFormProps {
  tripData: TripData;
  accounts: Account[];
  existing?: Transfer;
  onDone: () => void;
}

export function TransferForm({ tripData, accounts, existing, onDone }: TransferFormProps) {
  const { trip, wallets } = tripData;
  const { showToast } = useToast();
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);

  const [type, setType] = useState<'fund' | 'convertBack'>(existing?.type ?? 'fund');
  const [creatingWallet, setCreatingWallet] = useState(!existing && wallets.length === 0);
  const [walletId, setWalletId] = useState<string>(existing?.walletId ?? wallets[0]?.id ?? '');

  // Inline new wallet state
  const [newWalletName, setNewWalletName] = useState(`${trip.defaultCurrency ?? 'VND'} Cash`);
  const [newWalletKind, setNewWalletKind] = useState<Wallet['kind']>('cash');
  const [newWalletCurrency, setNewWalletCurrency] = useState<CurrencyCode>(
    trip.defaultCurrency && trip.defaultCurrency !== 'SGD' ? trip.defaultCurrency : 'VND',
  );
  const [newWalletOpening, setNewWalletOpening] = useState('');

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

  const selectedWallet = wallets.find((w) => w.id === walletId);
  const targetCurrency = creatingWallet
    ? newWalletCurrency
    : (selectedWallet?.currency ?? trip.defaultCurrency ?? 'VND');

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

    let targetWalletId = walletId;
    if (creatingWallet) {
      const trimmedName = newWalletName.trim();
      if (!trimmedName) {
        showToast('Wallet name is required', 'error');
        return;
      }
      const openingMinor = newWalletOpening.trim()
        ? parseAmountInput(newWalletOpening, newWalletCurrency)
        : 0;
      if (openingMinor === null || openingMinor < 0) {
        showToast('Opening balance must be 0 or greater', 'error');
        return;
      }
      const created = await saveWallet({
        tripId: trip.id,
        name: trimmedName,
        kind: newWalletKind,
        currency: newWalletCurrency.toUpperCase(),
        openingBalance: openingMinor,
      });
      targetWalletId = created.id;

      // Allow creating an opening-cash-only wallet with no transfer amounts entered!
      if (!homeText.trim() && !localText.trim() && openingMinor > 0) {
        showToast(`Created wallet "${created.name}" with opening balance`, 'success');
        onDone();
        return;
      }
    }

    if (!targetWalletId) {
      showToast('Select or create a wallet', 'error');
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
      walletId: targetWalletId,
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

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Fund vs Convert Back */}
        <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setType('fund')}
            className={`py-2.5 rounded-xl border transition-colors cursor-pointer ${
              type === 'fund'
                ? 'bg-primary-soft text-primary border-primary'
                : 'bg-subtle text-muted-foreground border-transparent'
            }`}
          >
            Fund Wallet (Out)
          </button>
          <button
            type="button"
            onClick={() => setType('convertBack')}
            className={`py-2.5 rounded-xl border transition-colors cursor-pointer ${
              type === 'convertBack'
                ? 'bg-owed-soft text-owed border-owed'
                : 'bg-subtle text-muted-foreground border-transparent'
            }`}
          >
            Convert Back (In)
          </button>
        </div>

        {/* Wallet Selector OR Inline Creation */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-muted-foreground">Wallet</label>
            {!existing && wallets.length > 0 && (
              <button
                type="button"
                onClick={() => setCreatingWallet((v) => !v)}
                className="text-xs font-semibold text-primary inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingWallet ? 'Pick Existing' : 'New Wallet'}
              </button>
            )}
          </div>

          {creatingWallet ? (
            <div className="p-3 rounded-2xl bg-subtle/70 border border-border space-y-2.5">
              <div className="text-xs font-bold">New Cash or App Wallet</div>
              <input
                type="text"
                placeholder="e.g. VND Cash, Revolut VND"
                value={newWalletName}
                onChange={(e) => setNewWalletName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-surface text-sm font-semibold outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface text-xs font-semibold">
                  {(['cash', 'app'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setNewWalletKind(k)}
                      className={`py-1.5 rounded-lg capitalize cursor-pointer ${
                        newWalletKind === k
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {k === 'cash' ? '💵 Cash' : '📱 App'}
                    </button>
                  ))}
                </div>
                <select
                  value={newWalletCurrency}
                  onChange={(e) => {
                    const cur = e.target.value;
                    setNewWalletCurrency(cur);
                    setNewWalletName(`${cur} ${newWalletKind === 'cash' ? 'Cash' : 'App'}`);
                  }}
                  className="h-10 px-2.5 rounded-xl bg-surface font-money text-sm font-bold outline-none"
                >
                  {COMMON_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                inputMode="decimal"
                placeholder={`Opening balance from past trip in ${newWalletCurrency} (SGD 0, optional)`}
                value={newWalletOpening}
                onChange={(e) => setNewWalletOpening(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-surface text-xs font-money outline-none"
              />
            </div>
          ) : (
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-subtle text-sm font-semibold outline-none focus:ring-2 focus:ring-primary"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.kind === 'cash' ? '💵' : '📱'} {w.name} ({w.currency})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Home & Local Amounts */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-muted-foreground">
                {type === 'fund' ? 'Paid' : 'Got Back'}
              </label>
              <div className="flex gap-1 text-[11px] font-money font-bold">
                {(['MYR', 'SGD'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setHomeCurrency(c)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      homeCurrency === c
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-subtle text-muted-foreground'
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
              placeholder={homeCurrency === 'MYR' ? 'e.g. 600' : 'e.g. 100'}
              value={homeText}
              onChange={(e) => setHomeText(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-subtle font-money text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">
              {type === 'fund' ? 'Received' : 'Returned'} ({targetCurrency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="e.g. 3.4m, 225k"
              value={localText}
              onChange={(e) => setLocalText(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-subtle font-money text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        {/* Date, Optional Account, Optional MYR Rate Override */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-2.5 rounded-xl bg-subtle text-xs font-money outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">
              Account <span className="font-normal">(opt.)</span>
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full h-10 px-2.5 rounded-xl bg-subtle text-xs outline-none"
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
            placeholder="Note (e.g. Airport money changer)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10 px-3 rounded-xl bg-subtle text-xs outline-none"
          />
          {homeCurrency === 'MYR' && (
            <input
              type="text"
              inputMode="decimal"
              placeholder={`MYR rate (default ${trip.rates.MYR ?? '3.30'})`}
              value={rateOverride}
              onChange={(e) => setRateOverride(e.target.value)}
              className="h-10 px-3 rounded-xl bg-subtle text-xs font-money outline-none"
            />
          )}
        </div>

        {/* Live Implied Rate Preview */}
        {previewSGD && (
          <div className="rounded-2xl bg-subtle p-3 space-y-1 text-xs font-money">
            <div className="flex justify-between">
              <span className="font-sans text-muted-foreground">Trip Total Impact</span>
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
