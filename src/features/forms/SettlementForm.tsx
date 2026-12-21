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
  const isAllSquare =
    netLocalEntries.length === 0 && netValued.abs().lt('0.005') && tripData.settlements.length === 0;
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
        <p className="text-xs text-muted-foreground">
          Record the net Splitwise payback in SGD or MYR. Edit the prefilled estimate to match what
          you actually transferred.
        </p>

        {/* Single Net Group Balance Reference */}
        {isAllSquare ? (
          <div className="p-3 rounded-xl bg-owed-soft text-owed text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            All square — your group expenses net to zero.
          </div>
        ) : (
          (netLocalEntries.length > 0 || netValued.abs().gte('0.005')) && (
            <div
              className={`p-3 rounded-xl text-xs space-y-0.5 ${
                isFriendsOwe ? 'bg-owed-soft text-owed' : 'bg-owe-soft text-owe'
              }`}
            >
              <div className="opacity-85">
                {isFriendsOwe ? 'Net: Friends owe you' : 'Net: You owe friends'}
              </div>
              <div className="font-money font-bold text-sm">
                {netLocalEntries.length > 0
                  ? netLocalEntries
                      .map(([c, m]) => formatMoney(Math.abs(m), c, { compact: true }))
                      .join(' · ')
                  : formatSGD(netValued.abs())}
                {netLocalEntries.length > 0 && (
                  <span className="font-normal opacity-85 ml-1.5">
                    (~{formatSGD(netValued.abs())})
                  </span>
                )}
              </div>
            </div>
          )
        )}

        <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setDirection('received')}
            className={`py-2.5 rounded-xl border cursor-pointer ${
              direction === 'received'
                ? 'bg-owed-soft text-owed border-owed'
                : 'bg-subtle text-muted-foreground border-transparent'
            }`}
          >
            ↓ Received (PayNow)
          </button>
          <button
            type="button"
            onClick={() => setDirection('paid')}
            className={`py-2.5 rounded-xl border cursor-pointer ${
              direction === 'paid'
                ? 'bg-owe-soft text-owe border-owe'
                : 'bg-subtle text-muted-foreground border-transparent'
            }`}
          >
            ↑ Paid to Friends
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2 space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Amount</label>
            <input
              type="text"
              inputMode="decimal"
              required
              placeholder="e.g. 21.00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-subtle font-money text-base font-bold outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">Currency</label>
            <div className="grid grid-cols-2 gap-1 p-1 h-11 rounded-xl bg-subtle text-xs font-money font-bold">
              {(['SGD', 'MYR'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`rounded-lg cursor-pointer ${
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
              {currency === 'MYR' ? 'MYR Rate (opt.)' : 'Note (opt.)'}
            </label>
            {currency === 'MYR' ? (
              <input
                type="text"
                inputMode="decimal"
                placeholder={trip.rates.MYR ?? '3.30'}
                value={rateOverride}
                onChange={(e) => setRateOverride(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-subtle text-xs font-money outline-none"
              />
            ) : (
              <input
                type="text"
                placeholder="e.g. Splitwise PayNow"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-subtle text-xs outline-none"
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
            className="w-full h-10 px-3 rounded-xl bg-subtle text-xs outline-none"
          />
        )}

        {previewSGD && !previewSGD.missingRate && (
          <div className="rounded-2xl bg-subtle p-3 text-xs font-money flex justify-between">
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
