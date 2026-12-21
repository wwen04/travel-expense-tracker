import { ClipboardCheck } from 'lucide-react';
import { m } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { EASE_OUT_EXPO } from '@/components/ui/MotionPrimitives';
import { formatMoney, formatSGD, type TripData, type TripLedger } from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';

interface WrapUpCardProps {
  tripData: TripData;
  ledger: TripLedger;
  onOpenSheet: (target: QuickAddTarget) => void;
}

export function WrapUpCard({ tripData, ledger, onOpenSheet }: WrapUpCardProps) {
  const { trip, expenses } = tripData;

  const walletsWithRemaining = ledger.wallets.filter((ws) => ws.remainingLocal > 0);
  const unconfirmedWallets = walletsWithRemaining.filter((ws) => {
    if (!ws.lastCheck) return true;
    if (trip.endDate && ws.lastCheck.date < trip.endDate) return true;
    return false;
  });

  const hasEstimated = ledger.estimated.count > 0;
  const hasUnsettledGroup = !ledger.group.isSettled;

  const remainingSteps =
    unconfirmedWallets.length + (hasEstimated ? 1 : 0) + (hasUnsettledGroup ? 1 : 0);

  if (remainingSteps === 0) {
    return null;
  }

  const totalRelevantSteps = Math.max(
    remainingSteps,
    walletsWithRemaining.length + (trip.isGroupTrip ? 1 : 0) + (hasEstimated ? 1 : 0),
  );
  const completedSteps = Math.max(0, totalRelevantSteps - remainingSteps);
  const progressPct = Math.round((completedSteps / Math.max(1, totalRelevantSteps)) * 100);

  const firstEstimatedExpense = hasEstimated
    ? expenses.find((e) => e.id === ledger.estimated.expenseIds[0])
    : undefined;

  return (
    <m.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
      className="meridian-card rounded-[24px] p-4 space-y-3"
      style={{ borderColor: 'var(--brand)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold tracking-tight text-primary">
              Trip Wrap-Up Checklist
            </h2>
            <p className="text-[11px] text-muted-foreground truncate">
              {remainingSteps} item{remainingSteps > 1 ? 's' : ''} left to lock in final total
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-primary-soft text-primary text-[10px] font-extrabold shrink-0">
          {completedSteps} / {totalRelevantSteps} done
        </span>
      </div>

      <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
        <m.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: Math.max(0.06, progressPct / 100) }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          style={{ transformOrigin: 'left' }}
          className="h-full rounded-full bg-primary"
        />
      </div>

      <div className="space-y-2">
        {unconfirmedWallets.map((ws) => (
          <div
            key={ws.wallet.id}
            className="rounded-2xl bg-subtle p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="text-xs min-w-0">
              <div className="font-bold truncate">Final cash · {ws.wallet.name}</div>
              <div className="text-[11px] text-muted-foreground font-money">
                Expected {formatMoney(ws.remainingLocal, ws.wallet.currency, { compact: true })} left
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="primary"
                size="sm"
                className="h-8 px-3"
                onClick={() =>
                  onOpenSheet({
                    mode: 'new',
                    tab: 'check',
                    walletId: ws.wallet.id,
                    prefillExpected: true,
                  })
                }
              >
                Confirm
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="h-8 px-2.5 bg-surface border border-border"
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
          <div className="rounded-2xl bg-subtle p-3 flex items-center justify-between gap-2">
            <div className="text-xs min-w-0">
              <div className="font-bold">
                {ledger.estimated.count} unbilled card charge{ledger.estimated.count > 1 ? 's' : ''}
              </div>
              <div className="text-[11px] text-muted-foreground font-money">
                ~{formatSGD(ledger.estimated.sgd)} estimated
              </div>
            </div>
            {firstEstimatedExpense && (
              <Button
                variant="soft"
                size="sm"
                className="h-8 px-3 shrink-0 bg-warn-soft text-warn"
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
          <div className="rounded-2xl bg-subtle p-3 flex items-center justify-between gap-2">
            <div className="text-xs min-w-0">
              <div className="font-bold">Settle group balance</div>
              <div className="text-[11px] text-muted-foreground font-money">
                {ledger.group.netValuedSGD.gte(0)
                  ? `Friends owe ~${formatSGD(ledger.group.unsettledSGD.abs())}`
                  : `You owe ~${formatSGD(ledger.group.unsettledSGD.abs())}`}
              </div>
            </div>
            <Button
              variant="soft"
              size="sm"
              className="h-8 px-3 shrink-0 bg-owed-soft text-owed"
              onClick={() => onOpenSheet({ mode: 'new', tab: 'settlement' })}
            >
              Settle up
            </Button>
          </div>
        )}
      </div>
    </m.section>
  );
}
