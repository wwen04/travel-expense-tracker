import { Banknote, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { deleteWallet, saveWallet } from '@/db';
import {
  COMMON_CURRENCIES,
  fromMinor,
  parseAmountInput,
  type CurrencyCode,
  type TripData,
  type Wallet,
} from '@/domain';

interface WalletFormProps {
  tripData: TripData;
  existing?: Wallet;
  onDone: (saved?: Wallet) => void;
}

function defaultWalletName(currency: CurrencyCode, kind: Wallet['kind']): string {
  return kind === 'cash' ? `${currency} Cash` : `Revolut ${currency}`;
}

export function WalletForm({ tripData, existing, onDone }: WalletFormProps) {
  const { trip } = tripData;
  const { showToast } = useToast();

  const initialCurrency: CurrencyCode =
    existing?.currency ??
    (trip.defaultCurrency && trip.defaultCurrency !== 'SGD' ? trip.defaultCurrency : 'VND');

  const [kind, setKind] = useState<Wallet['kind']>(existing?.kind ?? 'cash');
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [name, setName] = useState<string>(
    existing?.name ?? defaultWalletName(initialCurrency, 'cash'),
  );
  const [nameTouched, setNameTouched] = useState<boolean>(Boolean(existing));
  const [openingText, setOpeningText] = useState<string>(() =>
    existing && existing.openingBalance > 0
      ? fromMinor(existing.openingBalance, existing.currency).toString()
      : '',
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  function handleKindChange(nextKind: Wallet['kind']) {
    setKind(nextKind);
    if (!nameTouched) {
      setName(defaultWalletName(currency, nextKind));
    }
  }

  function handleCurrencyChange(nextCurrency: CurrencyCode) {
    setCurrency(nextCurrency);
    if (!nameTouched) {
      setName(defaultWalletName(nextCurrency, kind));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      showToast('Wallet name is required', 'error');
      return;
    }

    const openingMinor = openingText.trim() ? parseAmountInput(openingText, currency) : 0;
    if (openingMinor === null || openingMinor < 0) {
      showToast('Opening balance must be 0 or greater', 'error');
      return;
    }

    const saved = await saveWallet({
      id: existing?.id,
      createdAt: existing?.createdAt,
      tripId: trip.id,
      name: trimmedName,
      kind,
      currency: currency.toUpperCase(),
      openingBalance: openingMinor,
    });

    showToast(existing ? 'Wallet updated' : `Created "${saved.name}"`, 'success');
    onDone(saved);
  }

  async function handleDelete() {
    if (!existing) return;
    await deleteWallet(existing.id);
    setConfirmDelete(false);
    showToast('Wallet deleted');
    onDone();
  }

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Create a cash pocket or multi-currency app balance (e.g. Revolut, YouTrip, Wise) for this
          trip, then top it up whenever you exchange money.
        </p>

        {/* Kind Toggle */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-subtle text-xs font-bold">
          <button
            type="button"
            onClick={() => handleKindChange('cash')}
            className={`py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              kind === 'cash'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Banknote className="w-4 h-4" />
            Cash Pocket
          </button>
          <button
            type="button"
            onClick={() => handleKindChange('app')}
            className={`py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              kind === 'app'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            Multi-Currency App
          </button>
        </div>

        {/* Name & Currency */}
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2 space-y-1">
            <label className="text-xs font-bold text-muted-foreground">Wallet Name</label>
            <input
              type="text"
              required
              placeholder={kind === 'cash' ? 'e.g. VND Cash' : 'e.g. Revolut VND'}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameTouched(true);
              }}
              className="w-full h-11 px-3.5 rounded-2xl bg-subtle text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-muted-foreground">Currency</label>
            <select
              value={currency}
              onChange={(e) => handleCurrencyChange(e.target.value)}
              className="w-full h-11 px-2.5 rounded-2xl bg-subtle font-money text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
            >
              {COMMON_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Opening Balance */}
        <div className="space-y-1">
          <label className="text-xs font-bold text-muted-foreground">
            Opening Balance in {currency} <span className="font-normal">(optional)</span>
          </label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0 (carried over from a past trip)"
            value={openingText}
            onChange={(e) => setOpeningText(e.target.value)}
            className="w-full h-11 px-3.5 rounded-2xl bg-subtle font-money text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
          />
          <p className="text-[11px] text-muted-foreground">
            Leftover cash or app balance from an earlier trip starts at SGD 0 cost so it isn&apos;t
            double-counted.
          </p>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {existing && (
            <Button
              variant="danger"
              size="lg"
              aria-label="Delete wallet"
              onClick={() => setConfirmDelete(true)}
              className="px-4"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1">
            {existing ? 'Save Wallet' : 'Create Wallet'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete wallet?"
        description={`Delete "${existing?.name ?? ''}" and its exchanges & balance checks? Expenses paid from it will show a missing wallet warning.`}
        confirmLabel="Delete Wallet"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}
