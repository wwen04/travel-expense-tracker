import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Scale,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  formatMoney,
  formatSGD,
  type Account,
  type Expense,
  type TripData,
  type TripLedger,
  type TripStatus,
} from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { formatShortDate } from '@/lib/dates';

interface WalletsTabProps {
  tripData: TripData;
  accounts: Account[];
  ledger: TripLedger;
  tripStatus: TripStatus;
  onOpenSheet: (target: QuickAddTarget) => void;
  onOpenSummary: () => void;
}

export function WalletsTab({
  tripData,
  accounts,
  ledger,
  tripStatus,
  onOpenSheet,
  onOpenSummary,
}: WalletsTabProps) {
  const { trip, expenses, settlements } = tripData;
  const [groupDetailsOpen, setGroupDetailsOpen] = useState(false);

  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const estimatedExpenses = useMemo<Expense[]>(() => {
    const idSet = new Set(ledger.estimated.expenseIds);
    return expenses.filter((e) => idSet.has(e.id));
  }, [expenses, ledger.estimated.expenseIds]);

  const owedEntries = Object.entries(ledger.group.owedLocal);
  const oweEntries = Object.entries(ledger.group.oweLocal);
  const netEntries = Object.entries(ledger.group.netLocal);
  const showGroupPanel =
    trip.isGroupTrip ||
    owedEntries.length > 0 ||
    oweEntries.length > 0 ||
    settlements.length > 0;

  const isAllSquare = ledger.group.isSettled && settlements.length === 0;
  const isFriendsOwe = ledger.group.netValuedSGD.gt(0);

  return (
    <div className="space-y-4">
      {/* 1. Ongoing Trip Strip: Spent So Far (never includes cash on hand) */}
      {tripStatus === 'ongoing' && (
        <button
          type="button"
          onClick={onOpenSummary}
          className="w-full text-left rounded-2xl bg-surface border border-border px-4 py-3 flex items-center justify-between gap-3 hover:border-primary/40 transition-colors cursor-pointer"
        >
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Spent so far
            </div>
            <div className="font-money text-lg font-bold leading-tight mt-0.5">
              {formatSGD(ledger.spending.spentSoFarSGD)}
            </div>
          </div>
          <span className="text-xs font-semibold text-primary shrink-0">Summary →</span>
        </button>
      )}

      {/* 2. Wallets (Cash & Multi-Currency Apps) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Wallets
          </h2>
          <Button
            variant="soft"
            size="sm"
            onClick={() => onOpenSheet({ mode: 'new-wallet' })}
            className="h-8 px-2.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Wallet
          </Button>
        </div>

        {ledger.wallets.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-dashed border-border p-6 text-center space-y-2.5">
            <div className="text-2xl">💵</div>
            <div className="text-xs text-muted-foreground max-w-xs mx-auto">
              Create a cash pocket or multi-currency app wallet (Revolut, YouTrip, Wise) to track
              balances and exchanges.
            </div>
            <Button
              variant="soft"
              size="sm"
              onClick={() => onOpenSheet({ mode: 'new-wallet' })}
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Wallet
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {ledger.wallets.map((ws) => {
              const { wallet } = ws;
              const rateLabel = ws.effectiveRatePerSGD
                ? `1 SGD = ${ws.effectiveRatePerSGD.toFixed(ws.effectiveRatePerSGD.gte(100) ? 0 : 3)} ${wallet.currency}`
                : wallet.openingBalance > 0 && ws.netCostSGD.eq(0)
                  ? 'Carried over (SGD 0 cost)'
                  : 'No exchange logged yet';

              const balanceLabel =
                tripStatus === 'done'
                  ? 'Leftover (kept)'
                  : ws.lastCheck
                    ? `In hand (checked ${formatShortDate(ws.lastCheck.date)})`
                    : 'Expected on hand';

              return (
                <div
                  key={wallet.id}
                  className="rounded-2xl bg-surface border border-border p-4 space-y-3"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        {wallet.kind === 'cash' ? '💵' : '📱'} {wallet.name}
                      </div>
                      <div className="text-xs text-muted-foreground font-money mt-0.5">
                        {rateLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSheet({ mode: 'edit-wallet', wallet })}
                      aria-label={`Edit ${wallet.name}`}
                      className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-subtle flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Primary Balance + Meta */}
                  <div className="rounded-xl bg-subtle p-3 flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-muted-foreground">{balanceLabel}</div>
                      <div className="font-money text-xl font-bold leading-tight mt-0.5">
                        {formatMoney(ws.remainingLocal, wallet.currency)}
                      </div>
                    </div>
                    <div className="text-right font-money text-xs space-y-0.5 shrink-0">
                      {ws.unloggedLocal !== 0 && (
                        <div className="font-bold text-warn">
                          Unlogged:{' '}
                          {formatMoney(ws.unloggedLocal, wallet.currency, {
                            showCode: false,
                            compact: true,
                          })}
                        </div>
                      )}
                      {tripStatus === 'done' && !ws.leftoverSGD.eq(0) && (
                        <div className="text-muted-foreground">≈ {formatSGD(ws.leftoverSGD)}</div>
                      )}
                      <div className="text-muted-foreground">
                        Funded: {formatSGD(ws.netCostSGD)}
                      </div>
                    </div>
                  </div>

                  {/* Opening / Convert-back footnotes if present */}
                  {(wallet.openingBalance > 0 || ws.convertedBackSGD.gt(0)) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground font-money">
                      {wallet.openingBalance > 0 && (
                        <span>
                          Opening:{' '}
                          {formatMoney(wallet.openingBalance, wallet.currency, { compact: true })}
                        </span>
                      )}
                      {ws.convertedBackSGD.gt(0) && (
                        <span className="text-owed">
                          Converted back: −{formatSGD(ws.convertedBackSGD)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Quick Wallet Actions */}
                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() =>
                        onOpenSheet({
                          mode: 'new',
                          tab: 'exchange',
                          walletId: wallet.id,
                          transferType: 'fund',
                        })
                      }
                      className="h-9 px-2"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      Top up
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onOpenSheet({
                          mode: 'new',
                          tab: 'exchange',
                          walletId: wallet.id,
                          transferType: 'convertBack',
                        })
                      }
                      className="h-9 px-2"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Convert back
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onOpenSheet({ mode: 'new', tab: 'check', walletId: wallet.id })
                      }
                      className="h-9 px-2"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      Count cash
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Group Balance (Single Net Number) */}
      {showGroupPanel && (
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Group Balance
            </h2>
            <Button
              variant={ledger.group.isSettled ? 'secondary' : 'soft'}
              size="sm"
              onClick={() => onOpenSheet({ mode: 'new', tab: 'settlement' })}
              className="h-8 px-2.5"
            >
              {ledger.group.isSettled ? 'Add settlement' : 'Settle up'}
            </Button>
          </div>

          {isAllSquare ? (
            <div className="p-3.5 rounded-xl bg-owed-soft text-owed flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <div className="text-sm font-bold">All square</div>
                <div className="text-xs opacity-85">
                  {owedEntries.length > 0 || oweEntries.length > 0
                    ? 'Group payments balance out to zero.'
                    : 'No unsettled group expenses.'}
                </div>
              </div>
            </div>
          ) : ledger.group.isSettled ? (
            <div className="p-3.5 rounded-xl bg-owed-soft text-owed flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div>
                  <div className="text-sm font-bold">Settled</div>
                  <div className="text-xs opacity-85">
                    {ledger.group.settledSGD.gte(0)
                      ? `Received ${formatSGD(ledger.group.settledSGD)}`
                      : `Paid ${formatSGD(ledger.group.settledSGD.abs())}`}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`p-3.5 rounded-xl space-y-0.5 ${
                isFriendsOwe ? 'bg-owed-soft text-owed' : 'bg-owe-soft text-owe'
              }`}
            >
              <div className="text-xs opacity-85">
                {isFriendsOwe ? 'Friends owe you' : 'You owe friends'}
              </div>
              <div className="font-money text-base font-bold">
                {netEntries.length > 0
                  ? netEntries
                      .map(([c, m]) => formatMoney(Math.abs(m), c, { compact: true }))
                      .join(' · ')
                  : formatSGD(ledger.group.unsettledSGD.abs())}
                {netEntries.length > 0 && (
                  <span className="text-xs font-normal opacity-85 ml-1.5">
                    (~{formatSGD(ledger.group.unsettledSGD.abs())})
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Collapsible breakdown details */}
          {(owedEntries.length > 0 || oweEntries.length > 0 || settlements.length > 0) && (
            <div>
              <button
                type="button"
                onClick={() => setGroupDetailsOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {groupDetailsOpen ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Hide details
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Details
                  </>
                )}
              </button>

              {groupDetailsOpen && (
                <div className="mt-2 pt-2 border-t border-border space-y-1.5 text-xs font-money">
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-muted-foreground">Paid for others</span>
                    <span className="font-semibold text-owed">
                      {owedEntries.length > 0
                        ? owedEntries
                            .map(([c, m]) => formatMoney(m, c, { compact: true }))
                            .join(' · ')
                        : '0'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-muted-foreground">Others paid for you</span>
                    <span className="font-semibold text-owe">
                      {oweEntries.length > 0
                        ? oweEntries
                            .map(([c, m]) => formatMoney(m, c, { compact: true }))
                            .join(' · ')
                        : '0'}
                    </span>
                  </div>
                  {settlements.length > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="font-sans text-muted-foreground">Settled (net SGD)</span>
                      <span className="font-semibold">
                        {formatSGD(ledger.group.settledSGD, { signed: true })}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. Card Charges Awaiting Bill */}
      {estimatedExpenses.length > 0 && (
        <section className="rounded-2xl bg-surface border-2 border-warn/60 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-warn">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {estimatedExpenses.length} Card Charge{estimatedExpenses.length > 1 ? 's' : ''}{' '}
              Awaiting Bill
            </div>
            <span className="font-money text-xs font-bold text-warn">
              ~{formatSGD(ledger.estimated.sgd)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Tap any entry below to key in the real billed amount from your bank app.
          </p>
          <div className="space-y-1.5">
            {estimatedExpenses.map((e) => {
              const acct =
                e.payment?.method === 'account' ? accountsById.get(e.payment.accountId) : undefined;
              const val = ledger.expenseValuations[e.id];
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                  className="w-full text-left p-2.5 rounded-xl bg-warn-soft/50 hover:bg-warn-soft flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{e.description}</div>
                    <div className="text-muted-foreground truncate">
                      {acct?.name ?? 'Card'} · {formatShortDate(e.date)}
                    </div>
                  </div>
                  <div className="text-right font-money shrink-0">
                    <div className="font-bold">
                      {formatMoney(
                        e.payment?.method === 'account' ? e.payment.total : e.share,
                        e.currency,
                        { compact: true },
                      )}
                    </div>
                    {val && (
                      <div className="text-warn font-semibold">~{formatSGD(val.paymentSGD)}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
