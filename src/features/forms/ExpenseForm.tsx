import { Banknote, CreditCard, Plus, Smartphone, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { getCategoryIcon } from '@/components/ui/CategoryBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Accordion } from '@/components/ui/MotionPrimitives';
import { useToast } from '@/components/ui/Toast';
import { deleteExpense, saveExpense } from '@/db';
import {
  CATEGORIES,
  CATEGORY_MAP,
  COMMON_CURRENCIES,
  formatMoney,
  fromMinor,
  parseAmountInput,
  parsePositiveDecimal,
  type Account,
  type CategoryId,
  type CurrencyCode,
  type Expense,
  type Payment,
  type TripData,
  type TripLedger,
} from '@/domain';
import { todayISO } from '@/lib/dates';

interface ExpenseFormProps {
  tripData: TripData;
  accounts: Account[];
  ledger: TripLedger;
  existing?: Expense;
  onDone: () => void;
  onCreateWallet?: () => void;
}

export function ExpenseForm({
  tripData,
  accounts,
  ledger,
  existing,
  onDone,
  onCreateWallet,
}: ExpenseFormProps) {
  const { trip, wallets } = tripData;
  const { showToast } = useToast();
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);

  const initialPayKey = (): string => {
    if (existing?.payment?.method === 'wallet') return `wallet:${existing.payment.walletId}`;
    if (existing?.payment?.method === 'account') return `account:${existing.payment.accountId}`;
    if (wallets.length > 0) return `wallet:${wallets[0].id}`;
    if (activeAccounts.length > 0) return `account:${activeAccounts[0].id}`;
    return '';
  };

  const initialCurrency = (): CurrencyCode => {
    if (existing) return existing.currency;
    if (wallets.length > 0) return wallets[0].currency;
    return trip.defaultCurrency ?? 'SGD';
  };

  const [paidBy, setPaidBy] = useState<'me' | 'friend'>(existing?.paidBy ?? 'me');
  const [payKey, setPayKey] = useState<string>(initialPayKey);
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [totalText, setTotalText] = useState<string>(() => {
    if (!existing) return '';
    const minor =
      existing.paidBy === 'me' && existing.payment ? existing.payment.total : existing.share;
    return fromMinor(minor, existing.currency).toString();
  });
  const [isSplit, setIsSplit] = useState<boolean>(() => {
    if (!existing) return false;
    return (
      existing.paidBy === 'me' &&
      existing.payment !== undefined &&
      existing.payment.total !== existing.share
    );
  });
  const [groupN, setGroupN] = useState<number>(
    trip.defaultGroupSize
      ? Math.max(trip.unitSize + 1, trip.defaultGroupSize)
      : Math.max(trip.unitSize + 1, 4),
  );
  const [shareText, setShareText] = useState<string>(() => {
    if (!existing) return '';
    return fromMinor(existing.share, existing.currency).toString();
  });
  const [billedText, setBilledText] = useState<string>(() => {
    const p = existing?.payment;
    if (p?.method === 'account' && p.billedAmount !== undefined) {
      const acct = accounts.find((a) => a.id === p.accountId);
      return fromMinor(p.billedAmount, acct?.billingCurrency ?? 'SGD').toString();
    }
    return '';
  });
  const [category, setCategory] = useState<CategoryId>(existing?.category ?? 'food');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [place, setPlace] = useState(existing?.place ?? '');
  const [rateOverride, setRateOverride] = useState(existing?.rateOverride ?? '');
  const [note, setNote] = useState(existing?.note ?? '');

  // Structured flight / stay fields
  const [flightOrigin, setFlightOrigin] = useState(existing?.flight?.origin ?? 'SIN');
  const [flightDest, setFlightDest] = useState(existing?.flight?.destination ?? '');
  const [flightDepart, setFlightDepart] = useState(
    existing?.flight?.departDate ?? trip.startDate ?? todayISO(),
  );
  const [flightReturn, setFlightReturn] = useState(
    existing?.flight?.returnDate ?? trip.endDate ?? '',
  );
  const [flightPax, setFlightPax] = useState(existing?.flight?.pax ?? trip.unitSize);

  const [stayCity, setStayCity] = useState(
    existing?.stay?.city ?? existing?.place ?? trip.places?.[0] ?? '',
  );
  const [stayCityTouched, setStayCityTouched] = useState(Boolean(existing?.stay?.city));
  const [stayNights, setStayNights] = useState(existing?.stay?.nights ?? 2);
  const [stayGuests, setStayGuests] = useState(existing?.stay?.guests ?? trip.unitSize);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedWallet = payKey.startsWith('wallet:')
    ? wallets.find((w) => w.id === payKey.slice(7))
    : undefined;
  const selectedAccount = payKey.startsWith('account:')
    ? accounts.find((a) => a.id === payKey.slice(8))
    : undefined;

  const isForeignCard =
    paidBy === 'me' &&
    selectedAccount !== undefined &&
    currency.toUpperCase() !== selectedAccount.billingCurrency;

  const parsedTotal = parseAmountInput(totalText, currency);
  const parsedShare =
    paidBy === 'friend'
      ? parsedTotal
      : isSplit
        ? parseAmountInput(shareText, currency)
        : parsedTotal;

  const equalSplitMinor =
    parsedTotal !== null ? Math.round((parsedTotal * trip.unitSize) / Math.max(1, groupN)) : null;

  function handleSelectPayment(nextKey: string) {
    setPayKey(nextKey);
    if (nextKey.startsWith('wallet:')) {
      const w = wallets.find((item) => item.id === nextKey.slice(7));
      if (w) setCurrency(w.currency);
    }
  }

  function handlePlaceChange(nextPlace: string) {
    setPlace(nextPlace);
    if (!stayCityTouched && nextPlace.trim()) {
      setStayCity(nextPlace);
    }
  }

  function applyEqualSplit(nextN: number) {
    setGroupN(nextN);
    if (parsedTotal !== null) {
      const equalMinor = Math.round((parsedTotal * trip.unitSize) / Math.max(1, nextN));
      setShareText(fromMinor(equalMinor, currency).toString());
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (parsedTotal === null || parsedTotal === 0) {
      showToast('Enter a valid non-zero amount (e.g. 55k, 12.50, or -50 for refund)', 'error');
      return;
    }
    if (parsedShare === null) {
      showToast('Enter a valid share amount', 'error');
      return;
    }

    let payment: Payment | undefined;
    if (paidBy === 'me') {
      if (selectedWallet) {
        payment = { method: 'wallet', walletId: selectedWallet.id, total: parsedTotal };
      } else if (selectedAccount) {
        let billedAmount: number | undefined;
        if (isForeignCard && billedText.trim()) {
          const parsedBilled = parseAmountInput(billedText, selectedAccount.billingCurrency);
          if (parsedBilled === null) {
            showToast(`Invalid billed ${selectedAccount.billingCurrency} amount`, 'error');
            return;
          }
          billedAmount = parsedBilled;
        }
        payment = {
          method: 'account',
          accountId: selectedAccount.id,
          total: parsedTotal,
          billedAmount,
        };
      } else {
        showToast('Select a wallet or account (or create one first)', 'error');
        return;
      }
    }

    if (rateOverride.trim() && !parsePositiveDecimal(rateOverride)) {
      showToast('Rate override must be a positive number', 'error');
      return;
    }

    if (category === 'flights') {
      if (!flightOrigin.trim() || !flightDest.trim()) {
        showToast('Enter From and To airport/city for the flight', 'error');
        return;
      }
      if (!flightDepart) {
        showToast('Select a departure date for the flight', 'error');
        return;
      }
      if (!Number.isFinite(flightPax) || flightPax < 1) {
        showToast('Flight pax must be at least 1', 'error');
        return;
      }
    }

    if (category === 'accommodation') {
      if (!stayCity.trim()) {
        showToast('Enter a city for the stay', 'error');
        return;
      }
      if (!Number.isFinite(stayNights) || stayNights < 1) {
        showToast('Stay nights must be at least 1', 'error');
        return;
      }
      if (!Number.isFinite(stayGuests) || stayGuests < 1) {
        showToast('Stay guests must be at least 1', 'error');
        return;
      }
    }

    const desc = description.trim() || CATEGORY_MAP[category].label;

    const flight =
      category === 'flights'
        ? {
            origin: flightOrigin.trim().toUpperCase(),
            destination: flightDest.trim().toUpperCase(),
            departDate: flightDepart,
            returnDate: flightReturn || undefined,
            pax: Math.max(1, Math.round(flightPax)),
          }
        : undefined;

    const stay =
      category === 'accommodation'
        ? {
            city: stayCity.trim(),
            nights: Math.max(1, Math.round(stayNights)),
            guests: Math.max(1, Math.round(stayGuests)),
          }
        : undefined;

    await saveExpense({
      id: existing?.id,
      createdAt: existing?.createdAt,
      tripId: trip.id,
      date,
      place: place.trim() || undefined,
      category,
      description: desc,
      currency: currency.toUpperCase(),
      share: parsedShare,
      paidBy,
      payment,
      rateOverride: rateOverride.trim() || undefined,
      flight,
      stay,
      payerMember: existing?.payerMember ?? 'me',
      note: note.trim() || undefined,
    });

    showToast(existing ? 'Expense updated' : 'Expense saved', 'success');
    onDone();
  }

  async function handleDelete() {
    if (!existing) return;
    await deleteExpense(existing.id);
    setConfirmDelete(false);
    showToast('Expense deleted');
    onDone();
  }

  const owedMinorPreview =
    paidBy === 'me' && parsedTotal !== null && parsedShare !== null ? parsedTotal - parsedShare : 0;

  const previewWalletState = selectedWallet
    ? ledger.wallets.find((w) => w.wallet.id === selectedWallet.id)
    : undefined;

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Paid By Switch */}
        {(trip.isGroupTrip || paidBy === 'friend') && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-subtle text-xs font-bold">
            <button
              type="button"
              onClick={() => setPaidBy('me')}
              className={`py-2 rounded-xl transition-all cursor-pointer ${
                paidBy === 'me'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              I Paid (Wallet / Card)
            </button>
            <button
              type="button"
              onClick={() => setPaidBy('friend')}
              className={`py-2 rounded-xl transition-all cursor-pointer ${
                paidBy === 'friend'
                  ? 'bg-owe-soft text-owe shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Friend Paid (Splitwise)
            </button>
          </div>
        )}

        {/* Hero Centered Amount + Currency */}
        <div className="rounded-[24px] bg-subtle/70 border border-border px-4 py-4 text-center space-y-1.5">
          <label
            htmlFor="expense-hero-amount"
            className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            {paidBy === 'friend'
              ? 'Our Share (from Splitwise)'
              : isSplit
                ? 'Total Paid'
                : 'Amount'}
          </label>
          <div className="flex items-center justify-center gap-2">
            <input
              id="expense-hero-amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="0"
              value={totalText}
              onChange={(e) => setTotalText(e.target.value)}
              className="w-44 text-center bg-transparent font-amount text-3xl font-extrabold tracking-tight outline-none placeholder:text-muted-foreground/40"
            />
            <select
              aria-label="Currency"
              value={currency}
              disabled={paidBy === 'me' && selectedWallet !== undefined}
              onChange={(e) => setCurrency(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-surface border border-border font-money text-xs font-bold outline-none disabled:opacity-70 cursor-pointer"
            >
              {COMMON_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div className="text-[10px] text-muted-foreground">
            Shorthand supported: 55k, 1.2m, or −50 for refund
          </div>
        </div>

        {/* Paid With Horizontal Chips */}
        {paidBy === 'me' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-muted-foreground">Paid With</label>
              {onCreateWallet && (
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

            {wallets.length === 0 && activeAccounts.length === 0 ? (
              <div className="rounded-2xl bg-warn-soft text-warn p-3 text-xs">
                No wallets or accounts yet. Create a wallet from <strong>Wallets</strong> or add a
                card in <strong>Settings</strong>.
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {wallets.map((w) => {
                  const key = `wallet:${w.id}`;
                  const active = payKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectPayment(key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-subtle text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {w.kind === 'cash' ? (
                        <Banknote className="w-3.5 h-3.5" />
                      ) : (
                        <Smartphone className="w-3.5 h-3.5" />
                      )}
                      <span>{w.name}</span>
                      <span className="font-money text-[10px] opacity-80">{w.currency}</span>
                    </button>
                  );
                })}
                {activeAccounts.map((a) => {
                  const key = `account:${a.id}`;
                  const active = payKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectPayment(key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-subtle text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{a.name}</span>
                      <span className="font-money text-[10px] opacity-80">
                        {a.billingCurrency}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Foreign Card Billed Amount */}
        <Accordion open={Boolean(isForeignCard && selectedAccount)}>
          {selectedAccount && (
            <div className="p-3.5 rounded-2xl bg-warn-soft/60 border border-warn/30 space-y-1.5">
              <label className="text-xs font-extrabold text-warn block">
                Billed Amount in {selectedAccount.billingCurrency}{' '}
                <span className="font-medium">(optional — fill in from bank app)</span>
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder={`Billed ${selectedAccount.billingCurrency} (optional)`}
                value={billedText}
                onChange={(e) => setBilledText(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-surface font-money text-sm font-bold outline-none focus:ring-2 focus:ring-warn"
              />
            </div>
          )}
        </Accordion>

        {/* Group Split Section */}
        {paidBy === 'me' && trip.isGroupTrip && (
          <div className="meridian-card rounded-2xl p-3.5 space-y-2.5">
            <label className="flex items-center justify-between gap-2 text-xs font-extrabold cursor-pointer">
              <span>Split with group (we fronted for friends)</span>
              <input
                type="checkbox"
                checked={isSplit}
                onChange={(e) => {
                  const next = e.target.checked;
                  setIsSplit(next);
                  if (next && !shareText && equalSplitMinor !== null) {
                    setShareText(fromMinor(equalSplitMinor, currency).toString());
                  }
                }}
                className="w-4 h-4 accent-primary cursor-pointer"
              />
            </label>

            <Accordion open={isSplit}>
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Helper: N people (our unit = {trip.unitSize})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyEqualSplit(Math.max(trip.unitSize + 1, groupN - 1))}
                      className="w-7 h-7 rounded-xl bg-subtle font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="font-money font-bold w-5 text-center">{groupN}</span>
                    <button
                      type="button"
                      onClick={() => applyEqualSplit(groupN + 1)}
                      className="w-7 h-7 rounded-xl bg-subtle font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Our exact share (e.g. 43k)"
                    value={shareText}
                    onChange={(e) => setShareText(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-xl bg-subtle font-money text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
                  />
                  {equalSplitMinor !== null && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() =>
                        setShareText(fromMinor(equalSplitMinor, currency).toString())
                      }
                      className="h-10 shrink-0 font-money"
                    >
                      Equal (
                      {formatMoney(equalSplitMinor, currency, {
                        showCode: false,
                        compact: true,
                      })}
                      )
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Type any unequal share directly (e.g. 43k out of 100k).
                </p>
              </div>
            </Accordion>
          </div>
        )}

        {/* Category Chips */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-muted-foreground">Category</label>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const Icon = getCategoryIcon(cat.id);
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-subtle text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Description & Date */}
        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-3 space-y-1">
            <label className="text-xs font-bold text-muted-foreground">Description</label>
            <input
              type="text"
              placeholder={CATEGORY_MAP[category].label}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full h-11 px-3.5 rounded-2xl bg-subtle text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="col-span-2 space-y-1">
            <label className="text-xs font-bold text-muted-foreground">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-2.5 rounded-2xl bg-subtle text-xs font-money outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        {/* Optional Place */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-muted-foreground">
            Place <span className="font-normal">(optional)</span>
          </label>
          {trip.places && trip.places.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-0.5">
              {trip.places.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePlaceChange(place === p ? '' : p)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    place === p
                      ? 'bg-primary-soft text-primary'
                      : 'bg-subtle text-muted-foreground'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
          <input
            type="text"
            placeholder="e.g. Hanoi, Lijiang (leave blank if not needed)"
            value={place}
            onChange={(e) => handlePlaceChange(e.target.value)}
            className="w-full h-10 px-3.5 rounded-2xl bg-subtle text-xs outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Structured Flight Fields */}
        <Accordion open={category === 'flights'}>
          <div className="p-3.5 rounded-2xl bg-subtle/70 border border-border space-y-2.5">
            <div className="text-xs font-extrabold">Flight Details</div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">From</label>
                <input
                  type="text"
                  required={category === 'flights'}
                  placeholder="SIN"
                  value={flightOrigin}
                  onChange={(e) => setFlightOrigin(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money font-bold uppercase outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">To</label>
                <input
                  type="text"
                  required={category === 'flights'}
                  placeholder="SGN"
                  value={flightDest}
                  onChange={(e) => setFlightDest(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money font-bold uppercase outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">Pax</label>
                <input
                  type="number"
                  required={category === 'flights'}
                  min={1}
                  value={flightPax}
                  onChange={(e) => setFlightPax(Number(e.target.value) || 1)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money font-bold outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">Depart</label>
                <input
                  type="date"
                  required={category === 'flights'}
                  value={flightDepart}
                  onChange={(e) => setFlightDepart(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">
                  Return <span className="font-normal">(opt.)</span>
                </label>
                <input
                  type="date"
                  value={flightReturn}
                  onChange={(e) => setFlightReturn(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          </div>
        </Accordion>

        {/* Structured Stay Fields */}
        <Accordion open={category === 'accommodation'}>
          <div className="p-3.5 rounded-2xl bg-subtle/70 border border-border space-y-2.5">
            <div className="text-xs font-extrabold">Stay Details</div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">City</label>
                <input
                  type="text"
                  required={category === 'accommodation'}
                  placeholder="City"
                  value={stayCity}
                  onChange={(e) => {
                    setStayCity(e.target.value);
                    setStayCityTouched(true);
                  }}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-semibold outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">Nights</label>
                <input
                  type="number"
                  required={category === 'accommodation'}
                  min={1}
                  value={stayNights}
                  onChange={(e) => setStayNights(Number(e.target.value) || 1)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money font-bold outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">Pax</label>
                <input
                  type="number"
                  required={category === 'accommodation'}
                  min={1}
                  value={stayGuests}
                  onChange={(e) => setStayGuests(Number(e.target.value) || 1)}
                  className="w-full h-9 px-2.5 rounded-xl bg-surface text-xs font-money font-bold outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          </div>
        </Accordion>

        {/* Optional Note & Rate Override */}
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10 px-3.5 rounded-2xl bg-subtle text-xs outline-none focus:ring-2 focus:ring-primary"
          />
          <input
            type="text"
            inputMode="decimal"
            placeholder="Rate override (1 SGD = X)"
            value={rateOverride}
            onChange={(e) => setRateOverride(e.target.value)}
            className="h-10 px-3.5 rounded-2xl bg-subtle text-xs font-money outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Live Two-Ledger Impact Preview */}
        {parsedTotal !== null && parsedShare !== null && (
          <div className="rounded-2xl bg-subtle p-3.5 space-y-1.5 text-xs font-money">
            <div className="font-sans font-extrabold text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              Live Ledger Impact
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-sans text-muted-foreground">
                {paidBy === 'me'
                  ? selectedWallet
                    ? `Wallet (${selectedWallet.name})`
                    : selectedAccount
                      ? `Account (${selectedAccount.name})`
                      : 'Wallet / Account'
                  : 'Wallet'}
              </span>
              <span className="font-bold">
                {paidBy === 'me' ? `−${formatMoney(parsedTotal, currency)}` : 'No change'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-sans text-muted-foreground">
                Expense ({CATEGORY_MAP[category].shortLabel})
              </span>
              <span className="font-bold">
                {formatMoney(parsedShare, currency)}
                {previewWalletState?.sgdPerLocalUnit
                  ? ` (~SGD ${fromMinor(parsedShare, currency)
                      .times(previewWalletState.sgdPerLocalUnit)
                      .toFixed(2)})`
                  : ''}
              </span>
            </div>
            {(trip.isGroupTrip || paidBy === 'friend' || owedMinorPreview !== 0) && (
              <div className="flex justify-between gap-2">
                <span className="font-sans text-muted-foreground">Group Balance</span>
                {paidBy === 'friend' ? (
                  <span className="font-bold text-owe">
                    I owe {formatMoney(parsedShare, currency)}
                  </span>
                ) : owedMinorPreview > 0 ? (
                  <span className="font-bold text-owed">
                    Owed +{formatMoney(owedMinorPreview, currency)}
                  </span>
                ) : (
                  <span className="text-muted-foreground">Solo (0)</span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {existing && (
            <Button
              variant="danger"
              size="lg"
              aria-label="Delete expense"
              onClick={() => setConfirmDelete(true)}
              className="px-4"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1">
            {existing ? 'Save Expense' : 'Add Expense'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete expense?"
        description={`Delete "${existing?.description ?? ''}"?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}
