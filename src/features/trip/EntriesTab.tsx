import { AlertTriangle, MapPin, ReceiptText } from 'lucide-react';
import { m } from 'motion/react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
import { EASE_OUT_EXPO, staggerDelay } from '@/components/ui/MotionPrimitives';
import {
  formatMoney,
  formatSGD,
  toSGD,
  type Account,
  type BalanceCheck,
  type Expense,
  type ISODate,
  type Settlement,
  type Transfer,
  type TripData,
  type TripLedger,
} from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { formatMediumDate } from '@/lib/dates';

type FeedFilter = 'all' | 'expense' | 'transfer' | 'check' | 'settlement' | 'estimated';

type TimelineItem =
  | { kind: 'expense'; date: ISODate; createdAt: number; item: Expense }
  | { kind: 'transfer'; date: ISODate; createdAt: number; item: Transfer }
  | { kind: 'check'; date: ISODate; createdAt: number; item: BalanceCheck }
  | { kind: 'settlement'; date: ISODate; createdAt: number; item: Settlement };

interface EntriesTabProps {
  tripData: TripData;
  accounts: Account[];
  ledger: TripLedger;
  onEdit: (target: QuickAddTarget) => void;
  onAddNew: () => void;
}

export function EntriesTab({ tripData, accounts, ledger, onEdit, onAddNew }: EntriesTabProps) {
  const { trip, wallets, transfers, expenses, balanceChecks, settlements } = tripData;
  const [filter, setFilter] = useState<FeedFilter>('all');

  const walletsById = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const groupedByDate = useMemo(() => {
    const all: TimelineItem[] = [
      ...expenses.map((item) => ({
        kind: 'expense' as const,
        date: item.date,
        createdAt: item.createdAt,
        item,
      })),
      ...transfers.map((item) => ({
        kind: 'transfer' as const,
        date: item.date,
        createdAt: item.createdAt,
        item,
      })),
      ...balanceChecks.map((item) => ({
        kind: 'check' as const,
        date: item.date,
        createdAt: item.createdAt,
        item,
      })),
      ...settlements.map((item) => ({
        kind: 'settlement' as const,
        date: item.date,
        createdAt: item.createdAt,
        item,
      })),
    ];

    const filtered = all.filter((entry) => {
      if (filter === 'all') return true;
      if (filter === 'estimated') {
        return (
          entry.kind === 'expense' &&
          ledger.expenseValuations[entry.item.id]?.isEstimated === true
        );
      }
      return entry.kind === filter;
    });

    filtered.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.createdAt - a.createdAt;
    });

    const groups: { date: ISODate; items: TimelineItem[] }[] = [];
    for (const entry of filtered) {
      const last = groups[groups.length - 1];
      if (!last || last.date !== entry.date) {
        groups.push({ date: entry.date, items: [entry] });
      } else {
        last.items.push(entry);
      }
    }
    return groups;
  }, [expenses, transfers, balanceChecks, settlements, filter, ledger.expenseValuations]);

  const totalCount =
    expenses.length + transfers.length + balanceChecks.length + settlements.length;

  if (totalCount === 0) {
    return (
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
        className="meridian-card rounded-[28px] p-8 text-center space-y-4 mt-2"
      >
        <div className="w-14 h-14 rounded-[20px] bg-primary-soft text-primary flex items-center justify-center mx-auto">
          <ReceiptText className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <div className="text-base font-extrabold tracking-tight">No entries yet</div>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
            Tap the <strong>+</strong> button below to exchange cash, log a flight or hotel, or add
            an expense.
          </p>
        </div>
        <Button size="md" onClick={onAddNew}>
          Add First Entry
        </Button>
      </m.div>
    );
  }

  const filterPills: { id: FeedFilter; label: string }[] = [
    { id: 'all', label: `All (${totalCount})` },
    { id: 'expense', label: `Expenses (${expenses.length})` },
    { id: 'transfer', label: `Exchanges (${transfers.length})` },
    { id: 'check', label: `Checks (${balanceChecks.length})` },
    ...(trip.isGroupTrip || settlements.length > 0
      ? [{ id: 'settlement' as const, label: `Settlements (${settlements.length})` }]
      : []),
    ...(ledger.estimated.count > 0
      ? [{ id: 'estimated' as const, label: `Estimated (${ledger.estimated.count})` }]
      : []),
  ];

  let runningIdx = 0;

  return (
    <div className="space-y-4">
      {/* Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {filterPills.map((pill) => {
          const isActive = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'meridian-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {groupedByDate.length === 0 ? (
        <div className="meridian-card rounded-[24px] p-6 text-center text-xs text-muted-foreground">
          No entries match this filter.
        </div>
      ) : (
        groupedByDate.map((group) => (
          <section key={group.date} className="space-y-2">
            <h3 className="text-[11px] font-bold text-muted-foreground px-1">
              {formatMediumDate(group.date)}
            </h3>
            <div className="space-y-2">
              {group.items.map((entry) => {
                const idx = runningIdx++;

                if (entry.kind === 'expense') {
                  const e = entry.item;
                  const val = ledger.expenseValuations[e.id];
                  const owedMinor =
                    e.paidBy === 'me' && e.payment ? e.payment.total - e.share : 0;

                  let sourceLine = 'Friend paid · Splitwise';
                  if (e.paidBy === 'me' && e.payment) {
                    if (e.payment.method === 'wallet') {
                      const w = walletsById.get(e.payment.walletId);
                      sourceLine =
                        e.payment.total !== e.share
                          ? `Paid ${formatMoney(e.payment.total, e.currency, { compact: true })} · ${w?.name ?? 'Wallet'}`
                          : w?.name ?? 'Wallet';
                    } else {
                      const acct = accountsById.get(e.payment.accountId);
                      sourceLine =
                        e.payment.total !== e.share
                          ? `Paid ${formatMoney(e.payment.total, e.currency, { compact: true })} · ${acct?.name ?? 'Account'}`
                          : acct?.name ?? 'Account';
                    }
                  }

                  const hasPills =
                    e.paidBy === 'friend' || owedMinor > 0 || val?.isEstimated || Boolean(e.place);

                  return (
                    <m.button
                      key={`exp-${e.id}`}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                      onClick={() => onEdit({ mode: 'edit-expense', expense: e })}
                      className="w-full text-left meridian-card rounded-[22px] p-3.5 space-y-2 active:scale-[0.985] transition-transform cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <CategoryBadge kind={e.category} size="md" />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold truncate">{e.description}</div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {sourceLine}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-amount shrink-0">
                          <div className="text-xs font-extrabold">
                            {formatMoney(e.share, e.currency)}
                          </div>
                          {val && (
                            <div className="text-[11px] text-muted-foreground">
                              {val.isEstimated ? '~' : ''}
                              {formatSGD(val.shareSGD)}
                            </div>
                          )}
                        </div>
                      </div>

                      {hasPills && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-[52px]">
                          {e.paidBy === 'friend' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-owe-soft text-owe font-money">
                              I owe {formatMoney(e.share, e.currency, { compact: true })}
                            </span>
                          )}
                          {owedMinor > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-owed-soft text-owed font-money">
                              Owed +{formatMoney(owedMinor, e.currency, { compact: true })}
                            </span>
                          )}
                          {val?.isEstimated && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-warn-soft text-warn">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Estimated
                            </span>
                          )}
                          {e.place && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-subtle text-muted-foreground">
                              <MapPin className="w-2.5 h-2.5" />
                              {e.place}
                            </span>
                          )}
                        </div>
                      )}
                    </m.button>
                  );
                }

                if (entry.kind === 'transfer') {
                  const t = entry.item;
                  const w = walletsById.get(t.walletId);
                  const sgd = toSGD(t.homeAmount, t.homeCurrency, trip.rates, t.rateOverride);
                  const isFund = t.type === 'fund';

                  return (
                    <m.button
                      key={`tr-${t.id}`}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                      onClick={() => onEdit({ mode: 'edit-transfer', transfer: t })}
                      className="w-full text-left meridian-card rounded-[22px] p-3.5 flex items-center justify-between gap-2.5 active:scale-[0.985] transition-transform cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryBadge kind={isFund ? 'exchange' : 'convertBack'} size="md" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            {isFund ? 'Wallet Exchange' : 'Convert Back'}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {isFund
                              ? `${formatMoney(t.homeAmount, t.homeCurrency)} → ${w?.name ?? 'Wallet'}`
                              : `${w?.name ?? 'Wallet'} → ${formatMoney(t.homeAmount, t.homeCurrency)}`}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-amount shrink-0">
                        <div className={`text-xs font-extrabold ${isFund ? '' : 'text-owed'}`}>
                          {isFund ? '+' : '−'}
                          {formatMoney(t.localAmount, w?.currency ?? 'VND', { compact: true })}
                        </div>
                        {!sgd.missingRate && (
                          <div className="text-[11px] text-muted-foreground">
                            {isFund ? '+' : '−'}
                            {formatSGD(sgd.sgd)}
                          </div>
                        )}
                      </div>
                    </m.button>
                  );
                }

                if (entry.kind === 'check') {
                  const c = entry.item;
                  const w = walletsById.get(c.walletId);
                  return (
                    <m.button
                      key={`bc-${c.id}`}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                      onClick={() => onEdit({ mode: 'edit-check', check: c })}
                      className="w-full text-left meridian-card rounded-[22px] p-3.5 flex items-center justify-between gap-2.5 active:scale-[0.985] transition-transform cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryBadge kind="check" size="md" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">Balance Check</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {w?.name ?? 'Wallet'} · Counted in hand
                          </div>
                        </div>
                      </div>
                      <div className="font-amount text-xs font-extrabold shrink-0">
                        {formatMoney(c.counted, w?.currency ?? 'VND')}
                      </div>
                    </m.button>
                  );
                }

                const s = entry.item;
                const sgd = toSGD(s.amount, s.currency, trip.rates, s.rateOverride);
                const isRec = s.direction === 'received';
                return (
                  <m.button
                    key={`st-${s.id}`}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                    onClick={() => onEdit({ mode: 'edit-settlement', settlement: s })}
                    className="w-full text-left meridian-card rounded-[22px] p-3.5 flex items-center justify-between gap-2.5 active:scale-[0.985] transition-transform cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge kind="settlement" size="md" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">
                          Settlement {isRec ? 'Received' : 'Paid'}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {s.note || (isRec ? 'Reduces trip total' : 'Adds to trip total')}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-amount shrink-0">
                      <div className={`text-xs font-extrabold ${isRec ? 'text-owed' : 'text-owe'}`}>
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
                  </m.button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
