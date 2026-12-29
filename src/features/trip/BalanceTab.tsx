import type Big from 'big.js';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Handshake,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Accordion } from '@/components/ui/MotionPrimitives';
import {
  formatMoney,
  formatSGD,
  toSGD,
  type Account,
  type Expense,
  type TripData,
  type TripLedger,
  type TripStatus,
} from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { formatShortDate } from '@/lib/dates';
import { getWalletFinish } from '@/lib/palettes';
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
  const walletIndexById = useMemo(
    () => new Map(wallets.map((w, idx) => [w.id, { wallet: w, idx }])),
    [wallets],
  );

  const estimatedExpenses = useMemo<Expense[]>(() => {
    const idSet = new Set(ledger.estimated.expenseIds);
    return expenses.filter((e) => idSet.has(e.id));
  }, [expenses, ledger.estimated.expenseIds]);

  const owedEntries = Object.entries(ledger.group.owedLocal);
  const oweEntries = Object.entries(ledger.group.oweLocal);
  const remainingEntries = Object.entries(ledger.group.remainingLocal);
  const clearedEntries = Object.entries(ledger.group.clearedLocal);
  const showGroupPanel =
    trip.isGroupTrip ||
    owedEntries.length > 0 ||
    oweEntries.length > 0 ||
    settlements.length > 0;

  const isAllSquare = ledger.group.isSettled && settlements.length === 0;
  const isFriendsOwe = ledger.group.unsettledSGD.abs().gte('0.005')
    ? ledger.group.unsettledSGD.gt(0)
    : (remainingEntries[0]?.[1] ?? 0) > 0;
  const remainingHasMixedSigns =
    remainingEntries.some(([, m]) => m > 0) && remainingEntries.some(([, m]) => m < 0);

  const sortedSettlements = useMemo(
    () =>
      [...settlements].sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return b.createdAt - a.createdAt;
      }),
    [settlements],
  );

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
        label: isDone ? 'Leftover cash kept' : 'Cash on hand',
        sgd: ledger.spending.leftoverSGD,
      });
    }
    if (ledger.spending.openingSGD.abs().gte('0.005')) {
      rows.push({
        id: 'opening',
        label: 'Opening cash carried in',
        sgd: ledger.spending.openingSGD.neg(),
        signed: true,
      });
    }
    if (ledger.group.unsettledSGD.abs().gte('0.005')) {
      rows.push({
        id: 'unsettled',
        label: 'Unsettled group balance',
        sgd: ledger.group.unsettledSGD,
        signed: true,
      });
    }
    if (ledger.fxDifferenceSGD.abs().gte('0.005')) {
      rows.push({
        id: 'adjustment',
        label: 'FX difference',
        sgd: ledger.fxDifferenceSGD,
        signed: true,
      });
    }
    return rows;
  }, [
    isDone,
    ledger.spending.leftoverSGD,
    ledger.spending.openingSGD,
    ledger.group.unsettledSGD,
    ledger.fxDifferenceSGD,
  ]);

  return (
    <div className="space-y-4">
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
              Fix rates
            </button>
          </div>
          <ul className="text-xs space-y-0.5 list-disc pl-4 opacity-90">
            {ledger.warnings.slice(0, 3).map((w, idx) => (
              <li key={`${w.code}-${idx}`}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {isDone && <WrapUpCard tripData={tripData} ledger={ledger} onOpenSheet={onOpenSheet} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className={`space-y-4 ${showGroupPanel || estimatedExpenses.length > 0 ? 'lg:col-span-6' : 'hidden'}`}>
          {showGroupPanel && (
            <section className="meridian-card rounded-[24px] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Group balance</h2>
                <Button
                  variant={ledger.group.isSettled ? 'secondary' : 'soft'}
                  size="sm"
                  onClick={() => onOpenSheet({ mode: 'new', tab: 'settlement' })}
                  className="h-8 px-3 rounded-full"
                >
                  {ledger.group.isSettled ? 'Add settlement' : 'Settle up'}
                </Button>
              </div>

              {isAllSquare ? (
                <div className="p-3.5 rounded-2xl bg-owed-soft text-owed flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <div>
                    <div className="text-sm font-extrabold">All square</div>
                    <div className="text-xs opacity-85">Zero balance</div>
                  </div>
                </div>
              ) : ledger.group.isSettled ? (
                <div className="p-3.5 rounded-2xl bg-owed-soft text-owed flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold">Settled</div>
                    <div className="text-xs opacity-90 font-amount">
                      {settlements.length > 1 ? `${settlements.length} settlements · ` : ''}
                      {ledger.group.settledSGD.gte(0)
                        ? `Received ${formatSGD(ledger.group.settledSGD)}`
                        : `Paid ${formatSGD(ledger.group.settledSGD.abs())}`}
                    </div>
                  </div>
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                </div>
              ) : (
                <div
                  className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${
                    isFriendsOwe ? 'bg-owed-soft text-owed' : 'bg-owe-soft text-owe'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-medium opacity-85">
                      {isFriendsOwe ? 'Friends owe you' : 'You owe friends'}
                    </div>
                    <div className="font-amount text-base font-extrabold">
                      {remainingEntries.length > 0
                        ? remainingEntries
                            .map(([c, minor]) =>
                              remainingHasMixedSigns
                                ? `${minor > 0 ? '+' : '−'}${formatMoney(Math.abs(minor), c, { compact: true })}`
                                : formatMoney(Math.abs(minor), c, { compact: true }),
                            )
                            .join(' · ')
                        : formatSGD(ledger.group.unsettledSGD.abs())}
                      {remainingEntries.length > 0 && (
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

              {sortedSettlements.length > 0 && (
                <div className="rounded-2xl bg-subtle/60 border border-border divide-y divide-border overflow-hidden">
                  {sortedSettlements.map((s) => {
                    const isRec = s.direction === 'received';
                    const sgd = toSGD(s.amount, s.currency, trip.rates, s.rateOverride);
                    const clearedText =
                      s.cleared && s.cleared.length > 0
                        ? s.cleared
                            .map((item) =>
                              formatMoney(Math.abs(item.amount), item.currency, { compact: true }),
                            )
                            .join(' · ')
                        : null;
                    const meta = [formatShortDate(s.date), clearedText, s.note]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onOpenSheet({ mode: 'edit-settlement', settlement: s })}
                        className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2.5 hover:bg-subtle active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            {isRec ? 'Received' : 'Paid'}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">{meta}</div>
                        </div>
                        <div className="text-right font-amount shrink-0">
                          <div className={`text-xs font-bold ${isRec ? 'text-owed' : 'text-owe'}`}>
                            {isRec ? '−' : '+'}
                            {formatMoney(s.amount, s.currency)}
                          </div>
                          {!sgd.missingRate && s.currency !== 'SGD' && (
                            <div className="text-[11px] text-muted-foreground">
                              {isRec ? '−' : '+'}
                              {formatSGD(sgd.sgd)}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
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
                    <div className="mt-2.5 pt-2.5 border-t border-border space-y-1.5 text-xs font-amount">
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Paid for others</span>
                        <span className="font-bold text-owed">
                          {owedEntries.length > 0
                            ? owedEntries
                                .map(([c, minor]) => formatMoney(minor, c, { compact: true }))
                                .join(' · ')
                            : '0'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Others paid for you</span>
                        <span className="font-bold text-owe">
                          {oweEntries.length > 0
                            ? oweEntries
                                .map(([c, minor]) => formatMoney(minor, c, { compact: true }))
                                .join(' · ')
                            : '0'}
                        </span>
                      </div>
                      {clearedEntries.length > 0 && (
                        <div className="flex justify-between gap-2">
                          <span className="text-muted-foreground">Cleared balances</span>
                          <span className="font-bold">
                            {clearedEntries
                              .map(
                                ([c, minor]) =>
                                  `${minor > 0 ? '+' : '−'}${formatMoney(Math.abs(minor), c, { compact: true })}`,
                              )
                              .join(' · ')}
                          </span>
                        </div>
                      )}
                      {settlements.length > 0 && (
                        <div className="flex justify-between gap-2">
                          <span className="text-muted-foreground">Settled (net)</span>
                          <span className="font-bold">
                            {formatSGD(ledger.group.settledSGD, { signed: true })}
                          </span>
                        </div>
                      )}
                    </div>
                  </Accordion>
                </div>
              )}
            </section>
          )}

          {estimatedExpenses.length > 0 && (
            <section className="meridian-spotlight rounded-[24px] p-4 space-y-2.5 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {estimatedExpenses.length} awaiting bill
                </div>
                <span className="font-amount text-xs font-bold text-amber-300">
                  ~{formatSGD(ledger.estimated.sgd)}
                </span>
              </div>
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
                      className="w-full text-left p-3 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.985] flex items-center justify-between gap-2 text-xs transition-[transform,background-color] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{e.description}</div>
                        <div className="text-xs text-slate-300 truncate">
                          {acct?.name ?? 'Card'} · {formatShortDate(e.date)}
                        </div>
                      </div>
                      <div className="text-right font-amount shrink-0">
                        <div className="font-bold text-white">
                          {formatMoney(
                            e.payment?.method === 'account' ? e.payment.total : e.share,
                            e.currency,
                            { compact: true },
                          )}
                        </div>
                        {val && (
                          <div className="text-amber-300 font-semibold">
                            ~{formatSGD(val.paymentSGD)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <section
          className={`meridian-card rounded-[24px] p-4 space-y-3 ${
            showGroupPanel || estimatedExpenses.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'
          }`}
        >
          <h2 className="text-sm font-bold">Funding sources</h2>

          {!hasSources ? (
            <div className="text-xs text-muted-foreground">No money movements yet</div>
          ) : (
            <div className="space-y-2.5 text-xs font-amount">
              {ledger.sources.walletFunding.map((wf) => {
                const entry = walletIndexById.get(wf.walletId);
                const dotColor = entry
                  ? getWalletFinish(entry.wallet, entry.idx).edgeColor
                  : '#0EA5E9';
                return (
                  <div key={wf.walletId} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 truncate font-sans">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className="truncate">{entry?.wallet.name ?? 'Wallet'}</span>
                    </span>
                    <span className="font-bold shrink-0">{formatSGD(wf.netSgd)}</span>
                  </div>
                );
              })}

              {ledger.sources.byAccount.map((ac) => {
                const acct = accountsById.get(ac.accountId);
                return (
                  <div key={ac.accountId} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 truncate font-sans">
                      <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
                      <span className="truncate">
                        {acct?.name ?? 'Account'} ({acct?.billingCurrency ?? 'SGD'})
                      </span>
                      {ac.estimatedSgd.gt(0) && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-warn-soft text-warn font-bold shrink-0">
                          est.
                        </span>
                      )}
                    </span>
                    <span className="font-bold shrink-0">{formatSGD(ac.sgd)}</span>
                  </div>
                );
              })}

              {ledger.sources.settlements.receivedSgd.gt(0) && (
                <div className="flex items-center justify-between gap-2 text-owed">
                  <span className="inline-flex items-center gap-2 font-sans">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                    Settlement received
                  </span>
                  <span className="font-bold">
                    −{formatSGD(ledger.sources.settlements.receivedSgd)}
                  </span>
                </div>
              )}

              {ledger.sources.settlements.paidSgd.gt(0) && (
                <div className="flex items-center justify-between gap-2 text-owe">
                  <span className="inline-flex items-center gap-2 font-sans">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                    Settlement paid
                  </span>
                  <span className="font-bold">
                    +{formatSGD(ledger.sources.settlements.paidSgd)}
                  </span>
                </div>
              )}

              <div className="pt-2.5 border-t border-border flex items-center justify-between font-extrabold text-sm">
                <span className="font-sans">{isDone ? 'Trip total' : 'Total money out'}</span>
                <span>{formatSGD(ledger.totalSGD)}</span>
              </div>

              {alsoInTotal.length > 0 && (
                <div className="pt-2.5 border-t border-dashed border-border space-y-1.5 text-xs">
                  <div className="font-sans font-bold text-muted-foreground">Also in total</div>
                  {alsoInTotal.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-2">
                      <span className="font-sans text-muted-foreground">{row.label}</span>
                      <span className="font-semibold">
                        {formatSGD(row.sgd, { signed: row.signed })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
