import Big from 'big.js';
import { Check, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { deleteSettlement, saveSettlement } from '@/db';
import {
  COMMON_CURRENCIES,
  formatMoney,
  formatSGD,
  fromMinor,
  parseAmountInput,
  parsePositiveDecimal,
  toSGD,
  type CurrencyCode,
  type HomeCurrency,
  type Minor,
  type Settlement,
  type SettlementClearedItem,
  type TripData,
  type TripLedger,
} from '@/domain';
import { todayISO } from '@/lib/dates';

interface SettlementFormProps {
  tripData: TripData;
  ledger: TripLedger;
  existing?: Settlement;
  onDone: () => void;
}

interface ClearedRow {
  id: string;
  currency: CurrencyCode;
  /** 'owed' = clearing what friends owe us (+amount), 'owe' = clearing what we owe friends (-amount) */
  side: 'owed' | 'owe';
  checked: boolean;
  amountText: string;
  /** Remaining open amount in this currency (positive minor) for reference */
  openMinor?: Minor;
  /** Manually added currency row (not derived from currently open remainingLocal) */
  isCustom: boolean;
}

function buildInitialRows(
  tripData: TripData,
  ledger: TripLedger,
  existing?: Settlement,
): ClearedRow[] {
  const sortEntries = (entries: [CurrencyCode, Minor][]) =>
    [...entries].sort(([curA, minA], [curB, minB]) => {
      const sgdA = ledger.group.remainingValuedSGD[curA]?.abs() ?? new Big(Math.abs(minA));
      const sgdB = ledger.group.remainingValuedSGD[curB]?.abs() ?? new Big(Math.abs(minB));
      return sgdB.cmp(sgdA);
    });

  if (!existing) {
    return sortEntries(Object.entries(ledger.group.remainingLocal)).map(([cur, signedMinor]) => ({
      id: `open-${cur}`,
      currency: cur,
      side: signedMinor > 0 ? 'owed' : 'owe',
      checked: true,
      amountText: fromMinor(Math.abs(signedMinor), cur).toString(),
      openMinor: Math.abs(signedMinor),
      isCustom: false,
    }));
  }

  if (existing.cleared === undefined) {
    // Legacy one-shot settlement: if it's the sole settlement, pre-check netLocal so editing upgrades cleanly
    if (tripData.settlements.length === 1) {
      return Object.entries(ledger.group.netLocal).map(([cur, signedMinor]) => ({
        id: `legacy-${cur}`,
        currency: cur,
        side: signedMinor > 0 ? 'owed' : 'owe',
        checked: true,
        amountText: fromMinor(Math.abs(signedMinor), cur).toString(),
        openMinor: Math.abs(signedMinor),
        isCustom: false,
      }));
    }
    return [];
  }

  // Reconstruct open balances excluding this settlement
  const existingByCur = new Map<CurrencyCode, Minor>();
  for (const item of existing.cleared) {
    if (item.amount === 0) continue;
    const cur = item.currency.toUpperCase();
    existingByCur.set(cur, (existingByCur.get(cur) ?? 0) + item.amount);
  }

  const openExcludingThis: Record<CurrencyCode, Minor> = { ...ledger.group.remainingLocal };
  for (const [cur, amt] of existingByCur.entries()) {
    const next = (openExcludingThis[cur] ?? 0) + amt;
    if (next === 0) {
      delete openExcludingThis[cur];
    } else {
      openExcludingThis[cur] = next;
    }
  }

  const rows: ClearedRow[] = [];
  for (const [cur, amt] of existingByCur.entries()) {
    if (amt === 0) continue;
    const openForCur = openExcludingThis[cur] ?? 0;
    const sameSign = (amt > 0 && openForCur > 0) || (amt < 0 && openForCur < 0);
    rows.push({
      id: `existing-${cur}`,
      currency: cur,
      side: amt > 0 ? 'owed' : 'owe',
      checked: true,
      amountText: fromMinor(Math.abs(amt), cur).toString(),
      openMinor: sameSign ? Math.abs(openForCur) : undefined,
      isCustom: !sameSign,
    });
  }

  for (const [cur, val] of Object.entries(openExcludingThis)) {
    if (val === 0 || existingByCur.has(cur)) continue;
    rows.push({
      id: `open-${cur}`,
      currency: cur,
      side: val > 0 ? 'owed' : 'owe',
      checked: false,
      amountText: fromMinor(Math.abs(val), cur).toString(),
      openMinor: Math.abs(val),
      isCustom: false,
    });
  }

  return rows;
}

function computeSelectedEstimate(
  rows: ClearedRow[],
  ledger: TripLedger,
  isNew: boolean,
): { total: Big; anyValid: boolean; anyMissingRate: boolean } {
  let total = new Big(0);
  let anyValid = false;
  let anyMissingRate = false;

  for (const row of rows) {
    if (!row.checked) continue;
    const parsed = parseAmountInput(row.amountText, row.currency);
    if (parsed === null || parsed <= 0) continue;
    anyValid = true;
    const signedMinor = row.side === 'owed' ? parsed : -parsed;
    if (
      isNew &&
      row.openMinor !== undefined &&
      parsed === row.openMinor &&
      ledger.group.remainingValuedSGD[row.currency] !== undefined
    ) {
      total = total.plus(ledger.group.remainingValuedSGD[row.currency]);
    } else {
      const rate = ledger.currencyRates[row.currency];
      if (rate) {
        total = total.plus(fromMinor(signedMinor, row.currency).times(rate));
      } else {
        anyMissingRate = true;
      }
    }
  }

  return { total, anyValid, anyMissingRate };
}

function formatEstimateInHomeCurrency(
  absSgd: Big,
  homeCur: HomeCurrency,
  rates: Record<CurrencyCode, string>,
  override: string,
): string {
  if (homeCur === 'SGD') {
    return absSgd.toFixed(2);
  }
  const myrRate = parsePositiveDecimal(override.trim() || rates.MYR);
  if (!myrRate) {
    return '';
  }
  return absSgd.times(myrRate).toFixed(2);
}

export function SettlementForm({ tripData, ledger, existing, onDone }: SettlementFormProps) {
  const { trip } = tripData;
  const { showToast } = useToast();
  const isNew = !existing;

  const initialRows = useMemo(
    () => buildInitialRows(tripData, ledger, existing),
    [tripData, ledger, existing],
  );

  const initialEstimate = useMemo(
    () => computeSelectedEstimate(initialRows, ledger, isNew),
    [initialRows, ledger, isNew],
  );

  const [rows, setRows] = useState<ClearedRow[]>(initialRows);
  const [direction, setDirection] = useState<'received' | 'paid'>(() => {
    if (existing) return existing.direction;
    if (initialEstimate.anyValid && !initialEstimate.total.eq(0)) {
      return initialEstimate.total.gt(0) ? 'received' : 'paid';
    }
    return ledger.group.unsettledSGD.gte(0) ? 'received' : 'paid';
  });
  const [currency, setCurrency] = useState<HomeCurrency>(existing?.currency ?? 'SGD');
  const [rateOverride, setRateOverride] = useState(existing?.rateOverride ?? '');
  const [amountText, setAmountText] = useState<string>(() => {
    if (existing) {
      return fromMinor(existing.amount, existing.currency).toString();
    }
    if (initialEstimate.anyValid && initialEstimate.total.abs().gte('0.005')) {
      return initialEstimate.total.abs().toFixed(2);
    }
    return '';
  });
  const [amountManuallyEdited, setAmountManuallyEdited] = useState<boolean>(Boolean(existing));
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [note, setNote] = useState(existing?.note ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const availableCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>();
    if (trip.defaultCurrency) set.add(trip.defaultCurrency.toUpperCase());
    set.add('SGD');
    set.add('MYR');
    for (const c of Object.keys(trip.rates)) set.add(c.toUpperCase());
    for (const w of tripData.wallets) set.add(w.currency.toUpperCase());
    for (const c of COMMON_CURRENCIES) set.add(c.code);
    return [...set];
  }, [trip.defaultCurrency, trip.rates, tripData.wallets]);

  const selectedEstimate = useMemo(
    () => computeSelectedEstimate(rows, ledger, isNew),
    [rows, ledger, isNew],
  );

  const parsedAmount = parseAmountInput(amountText, currency);
  const previewSGD =
    parsedAmount !== null && parsedAmount > 0
      ? toSGD(parsedAmount, currency, trip.rates, rateOverride.trim() || undefined)
      : null;

  const fxDiffSGD = useMemo(() => {
    if (!previewSGD || previewSGD.missingRate || !selectedEstimate.anyValid || selectedEstimate.anyMissingRate) {
      return null;
    }
    const signedActualSGD = direction === 'received' ? previewSGD.sgd : previewSGD.sgd.neg();
    return selectedEstimate.total.minus(signedActualSGD);
  }, [previewSGD, selectedEstimate, direction]);

  const remainingAfterRows = useMemo(() => {
    const list: { currency: CurrencyCode; minor: Minor }[] = [];
    for (const row of rows) {
      if (row.openMinor === undefined) continue;
      if (!row.checked) {
        list.push({ currency: row.currency, minor: row.openMinor });
        continue;
      }
      const parsed = parseAmountInput(row.amountText, row.currency);
      if (parsed !== null && parsed > 0 && parsed < row.openMinor) {
        list.push({ currency: row.currency, minor: row.openMinor - parsed });
      }
    }
    return list;
  }, [rows]);

  function syncAmountFromRows(
    nextRows: ClearedRow[],
    nextHomeCurrency: HomeCurrency = currency,
    nextRateOverride: string = rateOverride,
  ) {
    if (!isNew || amountManuallyEdited) return;
    const est = computeSelectedEstimate(nextRows, ledger, true);
    if (est.anyValid && est.total.abs().gte('0.005')) {
      setDirection(est.total.gt(0) ? 'received' : 'paid');
      setAmountText(
        formatEstimateInHomeCurrency(est.total.abs(), nextHomeCurrency, trip.rates, nextRateOverride),
      );
    } else if (!est.anyValid) {
      setAmountText('');
    }
  }

  function updateRow(id: string, patch: Partial<ClearedRow>) {
    const nextRows = rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
    setRows(nextRows);
    syncAmountFromRows(nextRows);
  }

  function removeCustomRow(id: string) {
    const nextRows = rows.filter((r) => r.id !== id);
    setRows(nextRows);
    syncAmountFromRows(nextRows);
  }

  function addCustomRow() {
    const used = new Set(rows.map((r) => r.currency));
    const nextCur = availableCurrencies.find((c) => !used.has(c)) ?? availableCurrencies[0] ?? 'SGD';
    const nextRows: ClearedRow[] = [
      ...rows,
      {
        id: `custom-${crypto.randomUUID()}`,
        currency: nextCur,
        side: direction === 'received' ? 'owed' : 'owe',
        checked: true,
        amountText: '',
        isCustom: true,
      },
    ];
    setRows(nextRows);
  }

  function handleHomeCurrencyChange(nextCur: HomeCurrency) {
    setCurrency(nextCur);
    syncAmountFromRows(rows, nextCur, rateOverride);
  }

  function handleRateOverrideChange(nextRate: string) {
    setRateOverride(nextRate);
    if (currency === 'MYR') {
      syncAmountFromRows(rows, currency, nextRate);
    }
  }

  function applyEstimatedAmount() {
    if (!selectedEstimate.anyValid || selectedEstimate.total.abs().lt('0.005')) return;
    setDirection(selectedEstimate.total.gt(0) ? 'received' : 'paid');
    setAmountText(
      formatEstimateInHomeCurrency(
        selectedEstimate.total.abs(),
        currency,
        trip.rates,
        rateOverride,
      ),
    );
    setAmountManuallyEdited(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (parsedAmount === null || parsedAmount <= 0) {
      showToast(`Enter a positive ${currency} settlement amount`, 'error');
      return;
    }
    if (rateOverride.trim() && !parsePositiveDecimal(rateOverride)) {
      showToast('Rate override must be a positive number', 'error');
      return;
    }

    const clearedByCur = new Map<CurrencyCode, Minor>();
    for (const row of rows) {
      if (!row.checked) continue;
      const parsed = parseAmountInput(row.amountText, row.currency);
      if (parsed === null || parsed <= 0) {
        showToast(`Enter a positive ${row.currency} amount to settle, or uncheck it`, 'error');
        return;
      }
      const signed = row.side === 'owed' ? parsed : -parsed;
      const cur = row.currency.toUpperCase();
      clearedByCur.set(cur, (clearedByCur.get(cur) ?? 0) + signed);
    }

    const cleared: SettlementClearedItem[] = [];
    for (const [cur, amt] of clearedByCur.entries()) {
      if (amt !== 0) {
        cleared.push({ currency: cur, amount: amt });
      }
    }

    await saveSettlement({
      id: existing?.id,
      createdAt: existing?.createdAt,
      tripId: trip.id,
      date,
      direction,
      amount: parsedAmount,
      currency,
      cleared,
      rateOverride: rateOverride.trim() || undefined,
      note: note.trim() || undefined,
    });

    showToast(existing ? 'Settlement updated' : 'Settlement saved', 'success');
    onDone();
  }

  async function handleDelete() {
    if (!existing) return;
    await deleteSettlement(existing.id);
    setConfirmDelete(false);
    showToast('Settlement deleted');
    onDone();
  }

  const hasOpenBalances = Object.keys(ledger.group.remainingLocal).length > 0;

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Status Banner when nothing is open on a new settlement */}
        {isNew && !hasOpenBalances && (
          <div className="p-3 rounded-2xl bg-owed-soft text-owed text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <div className="space-y-0.5">
              <div className="font-extrabold">
                {tripData.settlements.length > 0 ? 'Group balance is settled' : 'All square'}
              </div>
              <div className="opacity-85 text-[11px]">
                You can still record an extra settlement or advance below.
              </div>
            </div>
          </div>
        )}

        {/* Balances to Clear (per-currency selection) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-muted-foreground">
              Balances to settle
            </span>
            <button
              type="button"
              onClick={addCustomRow}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add currency
            </button>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-2xl bg-subtle/70 border border-dashed border-border px-3.5 py-2.5 text-[11px] text-muted-foreground">
              No specific currency balance selected — saves as a direct settlement adjustment.
            </div>
          ) : (
            <div className="rounded-2xl bg-subtle/70 border border-border divide-y divide-border overflow-hidden">
              {rows.map((row) => {
                const parsedRow = parseAmountInput(row.amountText, row.currency);
                const rowRate = ledger.currencyRates[row.currency];
                const rowEstSgd =
                  parsedRow !== null && parsedRow > 0
                    ? isNew &&
                      row.openMinor !== undefined &&
                      parsedRow === row.openMinor &&
                      ledger.group.remainingValuedSGD[row.currency] !== undefined
                      ? ledger.group.remainingValuedSGD[row.currency].abs()
                      : rowRate
                        ? fromMinor(parsedRow, row.currency).times(rowRate)
                        : null
                    : null;

                return (
                  <div
                    key={row.id}
                    className={`px-3 py-2.5 flex items-center gap-2.5 transition-opacity ${
                      row.checked ? '' : 'opacity-55'
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={row.checked}
                      aria-label={`Settle ${row.currency}`}
                      onClick={() => updateRow(row.id, { checked: !row.checked })}
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        row.checked
                          ? 'bg-trip-gradient text-white'
                          : 'border border-border bg-surface'
                      }`}
                    >
                      {row.checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {row.isCustom ? (
                          <>
                            <Select
                              value={row.currency}
                              onChange={(e) =>
                                updateRow(row.id, { currency: e.target.value.toUpperCase() })
                              }
                              aria-label="Currency"
                              className="h-7 px-2 rounded-lg bg-surface border border-border text-[11px] font-money font-bold"
                            >
                              {availableCurrencies.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </Select>
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(row.id, {
                                  side: row.side === 'owed' ? 'owe' : 'owed',
                                })
                              }
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                                row.side === 'owed'
                                  ? 'bg-owed-soft text-owed'
                                  : 'bg-owe-soft text-owe'
                              }`}
                            >
                              {row.side === 'owed' ? 'Friends owe' : 'You owe'}
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-xs font-extrabold font-money">
                              {row.currency}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                row.side === 'owed'
                                  ? 'bg-owed-soft text-owed'
                                  : 'bg-owe-soft text-owe'
                              }`}
                            >
                              {row.side === 'owed' ? 'Friends owe' : 'You owe'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-[11px] text-muted-foreground font-money truncate">
                        {row.openMinor !== undefined && (
                          <span>
                            Open {formatMoney(row.openMinor, row.currency, { compact: true })}
                          </span>
                        )}
                        {row.openMinor !== undefined && rowEstSgd && <span> · </span>}
                        {rowEstSgd && <span>~{formatSGD(rowEstSgd)}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${row.currency} amount to settle`}
                        placeholder="0"
                        value={row.amountText}
                        onChange={(e) =>
                          updateRow(row.id, { amountText: e.target.value, checked: true })
                        }
                        className="w-24 h-8 px-2.5 rounded-xl bg-surface border border-border text-right text-xs font-amount font-bold outline-none focus:border-primary"
                      />
                      {row.isCustom && (
                        <button
                          type="button"
                          aria-label={`Remove ${row.currency}`}
                          onClick={() => removeCustomRow(row.id)}
                          className="w-7 h-7 rounded-lg text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Direction Switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-subtle text-xs font-bold">
          <button
            type="button"
            onClick={() => setDirection('received')}
            className={`py-2 rounded-xl transition-[color,background-color] cursor-pointer ${
              direction === 'received'
                ? 'bg-owed-soft text-owed shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            ↓ Received
          </button>
          <button
            type="button"
            onClick={() => setDirection('paid')}
            className={`py-2 rounded-xl transition-[color,background-color] cursor-pointer ${
              direction === 'paid'
                ? 'bg-owe-soft text-owe shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            ↑ Paid
          </button>
        </div>

        {/* Hero Centered Amount + Currency */}
        <div className="rounded-[24px] bg-subtle/70 border border-border px-4 py-4 text-center space-y-2">
          <label
            htmlFor="settlement-hero-amount"
            className="block text-xs font-semibold text-muted-foreground"
          >
            Actual amount {direction === 'received' ? 'received' : 'paid'}
          </label>
          <div className="flex items-center justify-center gap-2">
            <input
              id="settlement-hero-amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="0.00"
              value={amountText}
              onChange={(e) => {
                setAmountManuallyEdited(true);
                setAmountText(e.target.value);
              }}
              className="w-40 text-center bg-transparent font-amount text-3xl font-extrabold tracking-tight outline-none placeholder:text-muted-foreground/40"
            />
            <div className="inline-flex gap-1 p-1 rounded-xl bg-surface border border-border text-[11px] font-money font-bold">
              {(['SGD', 'MYR'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleHomeCurrencyChange(c)}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                    currency === c ? 'bg-trip-gradient' : 'text-muted-foreground'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          {selectedEstimate.anyValid &&
            !selectedEstimate.anyMissingRate &&
            selectedEstimate.total.abs().gte('0.005') && (
              <button
                type="button"
                onClick={applyEstimatedAmount}
                className="inline-flex items-center gap-1 text-[11px] font-money font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Est. {selectedEstimate.total.gt(0) ? 'receive' : 'pay'} ~
                {formatSGD(selectedEstimate.total.abs())}
              </button>
            )}
        </div>

        <div className="grid grid-cols-2 gap-2">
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
              {currency === 'MYR' ? 'MYR rate' : 'Note'}
            </label>
            {currency === 'MYR' ? (
              <input
                type="text"
                inputMode="decimal"
                placeholder={trip.rates.MYR ?? '3.30'}
                value={rateOverride}
                onChange={(e) => handleRateOverrideChange(e.target.value)}
                className="w-full h-10 px-3 rounded-2xl bg-subtle text-xs font-money outline-none"
              />
            ) : (
              <input
                type="text"
                placeholder="Note (e.g. Pre-trip, Alice)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full h-10 px-3 rounded-2xl bg-subtle text-xs outline-none"
              />
            )}
          </div>
        </div>

        {currency === 'MYR' && (
          <input
            type="text"
            placeholder="Note (e.g. Pre-trip, Alice)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full h-10 px-3.5 rounded-2xl bg-subtle text-xs outline-none"
          />
        )}

        {previewSGD && !previewSGD.missingRate && (
          <div className="rounded-2xl bg-subtle p-3.5 text-xs font-money space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="font-sans text-muted-foreground">Trip Total Impact</span>
              <span className={`font-bold ${direction === 'received' ? 'text-owed' : 'text-owe'}`}>
                {direction === 'received' ? '−' : '+'}
                {formatSGD(previewSGD.sgd)}
              </span>
            </div>
            {fxDiffSGD && fxDiffSGD.abs().gte('0.005') && (
              <div className="flex justify-between gap-2">
                <span className="font-sans text-muted-foreground">FX difference</span>
                <span className="font-semibold">
                  {formatSGD(fxDiffSGD, { signed: true })}
                </span>
              </div>
            )}
            {remainingAfterRows.length > 0 && (
              <div className="flex justify-between gap-2">
                <span className="font-sans text-muted-foreground">Still open after</span>
                <span className="font-semibold text-right">
                  {remainingAfterRows
                    .map((item) => formatMoney(item.minor, item.currency, { compact: true }))
                    .join(' · ')}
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
              aria-label="Delete settlement"
              onClick={() => setConfirmDelete(true)}
              className="px-4"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1">
            {existing ? 'Save Settlement' : 'Record Settlement'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete settlement?"
        description="Delete this settlement record?"
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}
