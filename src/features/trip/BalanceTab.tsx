import type Big from 'big.js';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Handshake,
  Smartphone,
} from 'lucide-react';
import { m } from 'motion/react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Accordion, EASE_OUT_EXPO, staggerDelay } from '@/components/ui/MotionPrimitives';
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
import { WrapUpCard } from './WrapUpCard';

interface BalanceTabProps {
  tripData: TripData;
  accounts: Account[];
  ledger: TripLedger;
  tripStatus: TripStatus;
  onOpenSheet: (target: QuickAddTarget) => void;
  onEditTrip: () => void;
}

export function BalanceTab({
  tripData,
  accounts,
  ledger,
  tripStatus,
  onOpenSheet,
  onEditTrip,
}: BalanceTabProps) {
  const { trip, expenses, settlements, wallets } = tripData;
  const isDone = tripStatus === 'done';
  const [groupDetailsOpen, setGroupDetailsOpen] = useState(false);

  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const walletsById = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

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

  const hasSources =
    ledger.sources.walletFunding.length > 0 ||
    ledger.sources.byAccount.length > 0 ||
    ledger.sources.settlements.receivedSgd.gt(0) ||
    ledger.sources.settlements.paidSgd.gt(0);

  const alsoInTotal = useMemo(() => {
    const rows: { id: string; label: string; sgd: Big; signed?: boolean }[] = [];
    if (ledger.spending.leftoverSGD.abs().gte('0.005')) {
      rows.push({
        id: 'leftover',
        label: isDone ? 'Leftover cash kept' : 'Cash on hand (in wallets)',
        sgd: ledger.spending.leftoverSGD,
      });
    }
    if (!ledger.group.isSettled && ledger.group.unsettledSGD.abs().gte('0.005')) {
      rows.push({
        id: 'unsettled',
        label: 'Unsettled group balance',
        sgd: ledger.group.unsettledSGD,
        signed: true,
      });
    }
    if (ledger.group.isSettled && ledger.group.adjustmentSGD.abs().gte('0.005')) {
      rows.push({
        id: 'adjustment',
        label: 'Settlement FX difference',
        sgd: ledger.group.adjustmentSGD,
        signed: true,
      });
    }
    return rows;
  }, [isDone, ledger.spending.leftoverSGD, ledger.group]);

  return (
    <div className="space-y-4">
      {/* 1. Calculation Warnings Banner */}
      {ledger.warnings.length > 0 && (
        <div className="rounded-[24px] bg-warn-soft text-warn border border-warn/25 p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {ledger.warnings.length} calculation notice{ledger.warnings.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={onEditTrip}
              className="text-xs font-extrabold underline cursor-pointer"
            >
              Fix Rates
            </button>
          </div>
          <ul className="text-xs space-y-0.5 list-disc pl-4 opacity-90">
            {ledger.warnings.slice(0, 3).map((w, idx) => (
              <li key={`${w.code}-${idx}`}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 2. Done-Trip Wrap-Up Checklist */}
      {isDone && <WrapUpCard tripData={tripData} ledger={ledger} onOpenSheet={onOpenSheet} />}

      {/* 3. Group Balance Card (Single Net Status + Accordion Details) */}
      {showGroupPanel && (
        <m.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: staggerDelay(1), ease: EASE_OUT_EXPO }}
          className="meridian-card rounded-[24px] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Group Balance
            </h2>
            <Button
              variant={ledger.group.isSettled ? 'secondary' : 'soft'}
              size="sm"
              onClick={() =>
                settlements.length > 0
                  ? onOpenSheet({ mode: 'edit-settlement', settlement: settlements[0] })
                  : onOpenSheet({ mode: 'new', tab: 'settlement' })
              }
              className="h-8 px-3 rounded-full"
            >
              {settlements.length > 0 ? 'Edit settlement' : 'Settle up'}
            </Button>
          </div>

          {isAllSquare ? (
            <div className="p-3.5 rounded-2xl bg-owed-soft text-owed flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <div className="text-sm font-extrabold">All square</div>
                <div className="text-xs opacity-85">
                  {owedEntries.length > 0 || oweEntries.length > 0
                    ? 'Group payments balance out to zero.'
                    : 'No unsettled group expenses.'}
                </div>
              </div>
            </div>
          ) : ledger.group.isSettled ? (
            <div className="p-3.5 rounded-2xl bg-owed-soft text-owed flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <div className="text-sm font-extrabold">Settled</div>
                <div className="text-xs opacity-85">
                  {ledger.group.settledSGD.gte(0)
                    ? `Received ${formatSGD(ledger.group.settledSGD)}`
                    : `Paid ${formatSGD(ledger.group.settledSGD.abs())}`}
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${
                isFriendsOwe ? 'bg-owed-soft text-owed' : 'bg-owe-soft text-owe'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-semibold opacity-85">
                  {isFriendsOwe ? 'Friends owe you (net)' : 'You owe friends (net)'}
                </div>
                <div className="font-amount text-base font-extrabold">
                  {netEntries.length > 0
                    ? netEntries
                        .map(([c, minor]) => formatMoney(Math.abs(minor), c, { compact: true }))
                        .join(' · ')
                    : formatSGD(ledger.group.unsettledSGD.abs())}
                  {netEntries.length > 0 && (
                    <span className="text-xs font-semibold opacity-80 ml-1.5">
                      (~{formatSGD(ledger.group.unsettledSGD.abs())})
                    </span>
                  )}
                </div>
              </div>
              <span className="w-9 h-9 rounded-xl bg-surface/60 flex items-center justify-center shrink-0">
                <Handshake className="w-4 h-4" />
              </span>
            </div>
          )}

          {(owedEntries.length > 0 || oweEntries.length > 0 || settlements.length > 0) && (
            <div>
              <button
                type="button"
                onClick={() => setGroupDetailsOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {groupDetailsOpen ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Hide breakdown
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    View breakdown
                  </>
                )}
              </button>

              <Accordion open={groupDetailsOpen}>
                <div className="mt-2.5 pt-2.5 border-t border-border space-y-1.5 text-xs font-money">
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-muted-foreground">Paid for others</span>
                    <span className="font-bold text-owed">
                      {owedEntries.length > 0
                        ? owedEntries
                            .map(([c, minor]) => formatMoney(minor, c, { compact: true }))
                            .join(' · ')
                        : '0'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-muted-foreground">Others paid for you</span>
                    <span className="font-bold text-owe">
                      {oweEntries.length > 0
                        ? oweEntries
                            .map(([c, minor]) => formatMoney(minor, c, { compact: true }))
                            .join(' · ')
                        : '0'}
                    </span>
                  </div>
                  {settlements.length > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="font-sans text-muted-foreground">Settled (net SGD)</span>
                      <span className="font-bold">
                        {formatSGD(ledger.group.settledSGD, { signed: true })}
                      </span>
                    </div>
                  )}
                </div>
              </Accordion>
            </div>
          )}
        </m.section>
      )}

      {/* 4. Card Charges Awaiting Bill Spotlight */}
      {estimatedExpenses.length > 0 && (
        <m.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: staggerDelay(2), ease: EASE_OUT_EXPO }}
          className="meridian-spotlight rounded-[24px] p-4 space-y-2.5 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {estimatedExpenses.length} Card Charge{estimatedExpenses.length > 1 ? 's' : ''}{' '}
              Awaiting Bill
            </div>
            <span className="font-money text-xs font-bold text-amber-300">
              ~{formatSGD(ledger.estimated.sgd)}
            </span>
          </div>
          <p className="text-[11px] opacity-75">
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
                  className="w-full text-left p-3 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.985] flex items-center justify-between gap-2 text-xs transition-all cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-white truncate">{e.description}</div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {acct?.name ?? 'Card'} · {formatShortDate(e.date)}
                    </div>
                  </div>
                  <div className="text-right font-money shrink-0">
                    <div className="font-bold text-white">
                      {formatMoney(
                        e.payment?.method === 'account' ? e.payment.total : e.share,
                        e.currency,
                        { compact: true },
                      )}
                    </div>
                    {val && (
                      <div className="text-amber-300 font-semibold">
                        ~{formatSGD(val.paymentSGD)} →
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </m.section>
      )}

      {/* 5. Where the Money Came From + Also in the Total */}
      <m.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: staggerDelay(3), ease: EASE_OUT_EXPO }}
        className="meridian-card rounded-[24px] p-4 space-y-3"
      >
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          Where the Money Came From
        </h2>

        {!hasSources ? (
          <div className="text-xs text-muted-foreground">No money movements logged yet.</div>
        ) : (
          <div className="space-y-2.5 text-xs">
            {ledger.sources.walletFunding.map((wf) => {
              const w = walletsById.get(wf.walletId);
              return (
                <div key={wf.walletId} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 truncate">
                    {w?.kind === 'cash' ? (
                      <Banknote className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <Smartphone className="w-3.5 h-3.5 text-primary shrink-0" />
                    )}
                    <span className="truncate">{w?.name ?? 'Wallet'} (net funding)</span>
                  </span>
                  <span className="font-money font-bold shrink-0">{formatSGD(wf.netSgd)}</span>
                </div>
              );
            })}

            {ledger.sources.byAccount.map((ac) => {
              const acct = accountsById.get(ac.accountId);
              return (
                <div key={ac.accountId} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 truncate">
                    <CreditCard className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">
                      {acct?.name ?? 'Account'} ({acct?.billingCurrency ?? 'SGD'})
                    </span>
                    {ac.estimatedSgd.gt(0) && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-warn-soft text-warn font-bold shrink-0">
                        est.
                      </span>
                    )}
                  </span>
                  <span className="font-money font-bold shrink-0">{formatSGD(ac.sgd)}</span>
                </div>
              );
            })}

            {ledger.sources.settlements.receivedSgd.gt(0) && (
              <div className="flex items-center justify-between gap-2 text-owed">
                <span className="inline-flex items-center gap-2">
                  <Handshake className="w-3.5 h-3.5 shrink-0" />
                  Settlements Received
                </span>
                <span className="font-money font-bold">
                  −{formatSGD(ledger.sources.settlements.receivedSgd)}
                </span>
              </div>
            )}

            {ledger.sources.settlements.paidSgd.gt(0) && (
              <div className="flex items-center justify-between gap-2 text-owe">
                <span className="inline-flex items-center gap-2">
                  <Handshake className="w-3.5 h-3.5 shrink-0" />
                  Settlements Paid
                </span>
                <span className="font-money font-bold">
                  +{formatSGD(ledger.sources.settlements.paidSgd)}
                </span>
              </div>
            )}

            <div className="pt-2.5 border-t border-border flex items-center justify-between font-extrabold text-sm">
              <span>{isDone ? 'Trip total' : 'Total money out'}</span>
              <span className="font-amount">{formatSGD(ledger.totalSGD)}</span>
            </div>

            {alsoInTotal.length > 0 && (
              <div className="pt-2.5 border-t border-dashed border-border space-y-1.5 text-[11px]">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                  Also in the total
                </div>
                {alsoInTotal.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="font-money font-semibold">
                      {formatSGD(row.sgd, { signed: row.signed })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </m.section>
    </div>
  );
}
