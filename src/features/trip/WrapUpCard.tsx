import { ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatMoney, formatSGD, type TripData, type TripLedger } from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';

interface WrapUpCardProps {
  tripData: TripData;
  ledger: TripLedger;
  onOpenSheet: (target: QuickAddTarget) => void;
}

export function WrapUpCard({ tripData, ledger, onOpenSheet }: WrapUpCardProps) {
  const { trip, expenses } = tripData;

  // Wallets with remaining balance that haven't been counted on/after trip endDate
  const unconfirmedWallets = ledger.wallets.filter((ws) => {
    if (ws.remainingLocal <= 0) return false;
    if (!ws.lastCheck) return true;
    if (trip.endDate && ws.lastCheck.date < trip.endDate) return true;
    return false;
  });

  const hasEstimated = ledger.estimated.count > 0;
  const hasUnsettledGroup = !ledger.group.isSettled;

  if (unconfirmedWallets.length === 0 && !hasEstimated && !hasUnsettledGroup) {
    return null;
  }

  const firstEstimatedExpense = hasEstimated
    ? expenses.find((e) => e.id === ledger.estimated.expenseIds[0])
    : undefined;

  return (
    <section className="rounded-2xl bg-surface border border-primary/40 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <ClipboardCheck className="w-4 h-4 text-primary shrink-0" />
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-primary">
            Trip Wrap-Up Checklist
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Confirm final balances to lock in your trip total.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {unconfirmedWallets.map((ws) => (
          <div
            key={ws.wallet.id}
            className="rounded-xl bg-subtle p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="text-xs min-w-0">
              <div className="font-bold truncate">
                ☐ Final cash for {ws.wallet.name}
              </div>
              <div className="text-muted-foreground font-money">
                Expected {formatMoney(ws.remainingLocal, ws.wallet.currency, { compact: true })} left
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="soft"
                size="sm"
                className="h-8 px-2.5"
                onClick={() =>
                  onOpenSheet({
                    mode: 'new',
                    tab: 'check',
                    walletId: ws.wallet.id,
                    prefillExpected: true,
                  })
                }
              >
                Confirm count
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="h-8 px-2.5"
                onClick={() =>
                  onOpenSheet({
                    mode: 'new',
                    tab: 'exchange',
                    walletId: ws.wallet.id,
                    transferType: 'convertBack',
                  })
                }
              >
                Convert back
              </Button>
            </div>
          </div>
        ))}

        {hasEstimated && (
          <div className="rounded-xl bg-subtle p-3 flex items-center justify-between gap-2">
            <div className="text-xs min-w-0">
              <div className="font-bold">
                ☐ Enter billed amount for {ledger.estimated.count} card charge
                {ledger.estimated.count > 1 ? 's' : ''}
              </div>
              <div className="text-muted-foreground font-money">
                ~{formatSGD(ledger.estimated.sgd)} estimated
              </div>
            </div>
            {firstEstimatedExpense && (
              <Button
                variant="soft"
                size="sm"
                className="h-8 px-2.5 shrink-0"
                onClick={() =>
                  onOpenSheet({ mode: 'edit-expense', expense: firstEstimatedExpense })
                }
              >
                Enter bill
              </Button>
            )}
          </div>
        )}

        {hasUnsettledGroup && (
          <div className="rounded-xl bg-subtle p-3 flex items-center justify-between gap-2">
            <div className="text-xs min-w-0">
              <div className="font-bold">☐ Settle group balance</div>
              <div className="text-muted-foreground font-money">
                {ledger.group.netValuedSGD.gte(0)
                  ? `Friends owe ~${formatSGD(ledger.group.unsettledSGD.abs())}`
                  : `You owe ~${formatSGD(ledger.group.unsettledSGD.abs())}`}
              </div>
            </div>
            <Button
              variant="soft"
              size="sm"
              className="h-8 px-2.5 shrink-0"
              onClick={() => onOpenSheet({ mode: 'new', tab: 'settlement' })}
            >
              Settle up
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
