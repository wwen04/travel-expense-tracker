import { CheckCircle2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { deleteSettlement, saveSettlement } from '@/db';
import {
  formatMoney,
  formatSGD,
  fromMinor,
  parseAmountInput,
  parsePositiveDecimal,
  toSGD,
  type HomeCurrency,
  type Settlement,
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

export function SettlementForm({ tripData, ledger, existing, onDone }: SettlementFormProps) {
  const { trip } = tripData;
  const { showToast } = useToast();

  const netValued = ledger.group.netValuedSGD;
  const unsettled = ledger.group.unsettledSGD;

  const [direction, setDirection] = useState<'received' | 'paid'>(
    existing?.direction ?? (netValued.gte(0) ? 'received' : 'paid'),
  );
  const [currency, setCurrency] = useState<HomeCurrency>(existing?.currency ?? 'SGD');
  const [amountText, setAmountText] = useState<string>(() => {
    if (existing) {
      return fromMinor(existing.amount, existing.currency).toString();
    }
    if (!ledger.group.isSettled && unsettled.abs().gte('0.01')) {
      return unsettled.abs().toFixed(2);
    }
    return '';
  });
  const [rateOverride, setRateOverride] = useState(existing?.rateOverride ?? '');
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [note, setNote] = useState(existing?.note ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const parsedAmount = parseAmountInput(amountText, currency);
  const previewSGD =
    parsedAmount !== null && parsedAmount > 0
      ? toSGD(parsedAmount, currency, trip.rates, rateOverride.trim() || undefined)
      : null;

  const netLocalEntries = Object.entries(ledger.group.netLocal);
  const hasExistingSettlement = Boolean(existing) || tripData.settlements.length > 0;
  const isAllSquare =
    netLocalEntries.length === 0 &&
    netValued.abs().lt('0.005') &&
    !hasExistingSettlement;
  const isFriendsOwe = netValued.gt(0);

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

    await saveSettlement({
      id: existing?.id,
      createdAt: existing?.createdAt,
      tripId: trip.id,
      date,
      direction,
      amount: parsedAmount,
      currency,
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

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <p className="text-xs text-muted-foreground leading-relaxed">
          {hasExistingSettlement
            ? 'This trip is already settled. Update the total settlement below if your final payback changed.'
            : 'Record the total net Splitwise payback in SGD or MYR. Edit the prefilled estimate to match what you actually transferred.'}
        </p>

        {/* Net Group Reference */}
        {hasExistingSettlement ? (
          <div className="p-3.5 rounded-2xl bg-owed-soft text-owed text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <div className="space-y-0.5">
              <div className="font-extrabold">
                Already settled ·{' '}
                {ledger.group.settledSGD.gte(0)
                  ? `Received ${formatSGD(ledger.group.settledSGD)}`
                  : `Paid ${formatSGD(ledger.group.settledSGD.abs())}`}
              </div>
              {netValued.abs().gte('0.005') && (
                <div className="opacity-85 font-money text-[11px]">
                  Estimated net was ~{formatSGD(netValued.abs())}
                </div>
              )}
            </div>
          </div>
        ) : isAllSquare ? (
          <div className="p-3 rounded-2xl bg-owed-soft text-owed text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            All square — your group expenses net to zero.
          </div>
        ) : (
          (netLocalEntries.length > 0 || netValued.abs().gte('0.005')) && (
            <div
              className={`p-3 rounded-2xl text-xs space-y-0.5 ${
                isFriendsOwe ? 'bg-owed-soft text-owed' : 'bg-owe-soft text-owe'
              }`}
            >
              <div className="opacity-85">
                {isFriendsOwe ? 'Net: Friends owe you' : 'Net: You owe friends'}
              </div>
              <div className="font-amount font-extrabold text-sm">
                {netLocalEntries.length > 0
                  ? netLocalEntries
                      .map(([c, m]) => formatMoney(Math.abs(m), c, { compact: true }))
                      .join(' · ')
                  : formatSGD(netValued.abs())}
                {netLocalEntries.length > 0 && (
                  <span className="font-semibold opacity-80 ml-1.5">
                    (~{formatSGD(netValued.abs())})
                  </span>
                )}
              </div>
            </div>
          )
        )}

        {/* Direction Switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-subtle text-xs font-bold">
          <button
            type="button"
            onClick={() => setDirection('received')}
            className={`py-2 rounded-xl transition-all cursor-pointer ${
              direction === 'received'
                ? 'bg-owed-soft text-owed shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            ↓ Received (PayNow)
          </button>
          <button
            type="button"
            onClick={() => setDirection('paid')}
            className={`py-2 rounded-xl transition-all cursor-pointer ${
              direction === 'paid'
                ? 'bg-owe-soft text-owe shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            ↑ Paid to Friends
          </button>
        </div>

        {/* Hero Centered Amount + Currency */}
        <div className="rounded-[24px] bg-subtle/70 border border-border px-4 py-4 text-center space-y-2">
          <label
            htmlFor="settlement-hero-amount"
            className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            Settlement Amount
          </label>
          <div className="flex items-center justify-center gap-2">
            <input
              id="settlement-hero-amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="0.00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className="w-40 text-center bg-transparent font-amount text-3xl font-extrabold tracking-tight outline-none placeholder:text-muted-foreground/40"
            />
            <div className="inline-flex gap-1 p-1 rounded-xl bg-surface border border-border text-[11px] font-money font-bold">
              {(['SGD', 'MYR'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                    currency === c
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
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
              {currency === 'MYR' ? 'MYR Rate (opt.)' : 'Note (opt.)'}
            </label>
            {currency === 'MYR' ? (
              <input
                type="text"
                inputMode="decimal"
                placeholder={trip.rates.MYR ?? '3.30'}
                value={rateOverride}
                onChange={(e) => setRateOverride(e.target.value)}
                className="w-full h-10 px-3 rounded-2xl bg-subtle text-xs font-money outline-none"
              />
            ) : (
              <input
                type="text"
                placeholder="e.g. Splitwise PayNow"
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
            placeholder="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full h-10 px-3.5 rounded-2xl bg-subtle text-xs outline-none"
          />
        )}

        {previewSGD && !previewSGD.missingRate && (
          <div className="rounded-2xl bg-subtle p-3.5 text-xs font-money flex justify-between">
            <span className="font-sans text-muted-foreground">Trip Total Impact</span>
            <span className={`font-bold ${direction === 'received' ? 'text-owed' : 'text-owe'}`}>
              {direction === 'received' ? '−' : '+'}
              {formatSGD(previewSGD.sgd)}
            </span>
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
