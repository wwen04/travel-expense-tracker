import { AlertTriangle, MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  CATEGORY_MAP,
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
      <div className="rounded-3xl bg-surface border border-border p-8 text-center space-y-3">
        <div className="text-2xl">🧾</div>
        <div className="text-sm font-bold">No entries yet</div>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          Tap the <strong>+</strong> button to exchange cash, log a flight or hotel, or add an
          expense.
        </p>
        <Button size="sm" onClick={onAddNew}>
          Add First Entry
        </Button>
      </div>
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
      ? [{ id: 'estimated' as const, label: `⚠ Estimated (${ledger.estimated.count})` }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Filter pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {filterPills.map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setFilter(pill.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              filter === pill.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {groupedByDate.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-6 text-center text-xs text-muted-foreground">
          No entries match this filter.
        </div>
      ) : (
        groupedByDate.map((group) => (
          <section key={group.date} className="space-y-2">
            <h3 className="text-xs font-bold text-muted-foreground px-1">
              {formatMediumDate(group.date)}
            </h3>
            <div className="space-y-2">
              {group.items.map((entry) => {
                if (entry.kind === 'expense') {
                  const e = entry.item;
                  const cat = CATEGORY_MAP[e.category];
                  const val = ledger.expenseValuations[e.id];
                  const owedMinor =
                    e.paidBy === 'me' && e.payment ? e.payment.total - e.share : 0;

                  let sourceLine = 'Friend paid · No wallet impact';
                  if (e.paidBy === 'me' && e.payment) {
                    if (e.payment.method === 'wallet') {
                      const w = walletsById.get(e.payment.walletId);
                      sourceLine =
                        e.payment.total !== e.share
                          ? `Paid ${formatMoney(e.payment.total, e.currency, { compact: true })} from ${w?.name ?? 'Wallet'}`
                          : w?.name ?? 'Wallet';
                    } else {
                      const acct = accountsById.get(e.payment.accountId);
                      sourceLine =
                        e.payment.total !== e.share
                          ? `Paid ${formatMoney(e.payment.total, e.currency, { compact: true })} on ${acct?.name ?? 'Account'}`
                          : acct?.name ?? 'Account';
                    }
                  }

                  return (
                    <button
                      key={`exp-${e.id}`}
                      type="button"
                      onClick={() => onEdit({ mode: 'edit-expense', expense: e })}
                      className="w-full text-left rounded-2xl bg-surface border border-border p-3.5 space-y-1.5 hover:border-primary/40 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            {cat.emoji} {e.description}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">{sourceLine}</div>
                        </div>
                        <div className="text-right font-money shrink-0">
                          <div className="text-sm font-bold">
                            {formatMoney(e.share, e.currency)}
                          </div>
                          {val && (
                            <div className="text-xs text-muted-foreground">
                              {val.isEstimated ? '~' : ''}
                              {formatSGD(val.shareSGD)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {e.paidBy === 'friend' && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-owe-soft text-owe font-money">
                            I owe {formatMoney(e.share, e.currency, { compact: true })}
                          </span>
                        )}
                        {owedMinor > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-owed-soft text-owed font-money">
                            Owed +{formatMoney(owedMinor, e.currency, { compact: true })}
                          </span>
                        )}
                        {val?.isEstimated && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warn-soft text-warn">
                            <AlertTriangle className="w-3 h-3" />
                            Estimated
                          </span>
                        )}
                        {e.excludeFromTripCost && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-subtle text-muted-foreground">
                            Excl. trip cost
                          </span>
                        )}
                        {e.place && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-subtle text-muted-foreground">
                            <MapPin className="w-2.5 h-2.5" />
                            {e.place}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                }

                if (entry.kind === 'transfer') {
                  const t = entry.item;
                  const w = walletsById.get(t.walletId);
                  const sgd = toSGD(t.homeAmount, t.homeCurrency, trip.rates, t.rateOverride);
                  const isFund = t.type === 'fund';

                  return (
                    <button
                      key={`tr-${t.id}`}
                      type="button"
                      onClick={() => onEdit({ mode: 'edit-transfer', transfer: t })}
                      className="w-full text-left rounded-2xl bg-surface border border-border p-3.5 flex items-center justify-between gap-3 hover:border-primary/40 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          {isFund ? '💱 Wallet Exchange' : '↩️ Convert Back'}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {isFund
                            ? `${formatMoney(t.homeAmount, t.homeCurrency)} → ${w?.name ?? 'Wallet'}`
                            : `${w?.name ?? 'Wallet'} → ${formatMoney(t.homeAmount, t.homeCurrency)}`}
                        </div>
                      </div>
                      <div className="text-right font-money shrink-0">
                        <div className={`text-sm font-bold ${isFund ? '' : 'text-owed'}`}>
                          {isFund ? '+' : '−'}
                          {formatMoney(t.localAmount, w?.currency ?? 'VND', { compact: true })}
                        </div>
                        {!sgd.missingRate && (
                          <div className="text-xs text-muted-foreground">
                            {isFund ? '+' : '−'}
                            {formatSGD(sgd.sgd)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                }

                if (entry.kind === 'check') {
                  const c = entry.item;
                  const w = walletsById.get(c.walletId);
                  return (
                    <button
                      key={`bc-${c.id}`}
                      type="button"
                      onClick={() => onEdit({ mode: 'edit-check', check: c })}
                      className="w-full text-left rounded-2xl bg-surface border border-border p-3.5 flex items-center justify-between gap-3 hover:border-primary/40 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">💵 Balance Check</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {w?.name ?? 'Wallet'} · Counted in hand
                        </div>
                      </div>
                      <div className="font-money text-sm font-bold shrink-0">
                        {formatMoney(c.counted, w?.currency ?? 'VND')}
                      </div>
                    </button>
                  );
                }

                const s = entry.item;
                const sgd = toSGD(s.amount, s.currency, trip.rates, s.rateOverride);
                const isRec = s.direction === 'received';
                return (
                  <button
                    key={`st-${s.id}`}
                    type="button"
                    onClick={() => onEdit({ mode: 'edit-settlement', settlement: s })}
                    className="w-full text-left rounded-2xl bg-surface border border-border p-3.5 flex items-center justify-between gap-3 hover:border-primary/40 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        🤝 Settlement {isRec ? 'Received' : 'Paid'}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {s.note || (isRec ? 'Reduces trip total' : 'Adds to trip total')}
                      </div>
                    </div>
                    <div className="text-right font-money shrink-0">
                      <div className={`text-sm font-bold ${isRec ? 'text-owed' : 'text-owe'}`}>
                        {isRec ? '−' : '+'}
                        {formatMoney(s.amount, s.currency)}
                      </div>
                      {!sgd.missingRate && s.currency !== 'SGD' && (
                        <div className="text-xs text-muted-foreground">
                          {isRec ? '−' : '+'}
                          {formatSGD(sgd.sgd)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
