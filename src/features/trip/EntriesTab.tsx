import { AlertTriangle, ReceiptText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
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
import type { TripPalette } from '@/lib/palettes';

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
  palette: TripPalette;
  onEdit: (target: QuickAddTarget) => void;
  onAddNew: () => void;
}

export function EntriesTab({
  tripData,
  accounts,
  ledger,
  palette,
  onEdit,
  onAddNew,
}: EntriesTabProps) {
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
      <div className="meridian-card rounded-[26px] p-8 text-center space-y-4 mt-2 max-w-md mx-auto">
        <div className="w-14 h-14 rounded-[20px] bg-primary-soft text-primary flex items-center justify-center mx-auto">
          <ReceiptText className="w-7 h-7" />
        </div>
        <div className="text-base font-extrabold tracking-tight">No entries yet</div>
        <Button size="md" onClick={onAddNew}>
          Add entry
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
      ? [{ id: 'settlement' as const, label: `Settled (${settlements.length})` }]
      : []),
    ...(ledger.estimated.count > 0
      ? [{ id: 'estimated' as const, label: `Estimated (${ledger.estimated.count})` }]
      : []),
  ];

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Filter Pills with right-edge scroll fade */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mask-fade-x pr-8 pb-0.5">
        {filterPills.map((pill) => {
          const isActive = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-[transform,color,background-color] active:scale-95 cursor-pointer ${
                isActive
                  ? 'text-white shadow-sm'
                  : 'meridian-card text-muted-foreground hover:text-foreground'
              }`}
              style={isActive ? { backgroundColor: palette.accent } : undefined}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {groupedByDate.length === 0 ? (
        <div className="meridian-card rounded-[22px] p-6 text-center text-xs text-muted-foreground">
          No entries match this filter
        </div>
      ) : (
        groupedByDate.map((group) => (
          <section key={group.date} className="space-y-1.5">
            <h3 className="text-xs font-bold text-muted-foreground px-1">
              {formatMediumDate(group.date)}
            </h3>

            {/* Unified single-surface day group with crisp 1px dividers */}
            <div className="meridian-card rounded-[22px] divide-y divide-border overflow-hidden">
              {group.items.map((entry) => {
                if (entry.kind === 'expense') {
                  const e = entry.item;
                  const val = ledger.expenseValuations[e.id];
                  const owedMinor =
                    e.paidBy === 'me' && e.payment ? e.payment.total - e.share : 0;

                  let sourceLabel = 'Friend paid';
                  if (e.paidBy === 'me' && e.payment) {
                    if (e.payment.method === 'wallet') {
                      const w = walletsById.get(e.payment.walletId);
                      sourceLabel =
                        e.payment.total !== e.share
                          ? `Paid ${formatMoney(e.payment.total, e.currency, { compact: true })} · ${w?.name ?? 'Wallet'}`
                          : (w?.name ?? 'Wallet');
                    } else {
                      const acct = accountsById.get(e.payment.accountId);
                      sourceLabel =
                        e.payment.total !== e.share
                          ? `Paid ${formatMoney(e.payment.total, e.currency, { compact: true })} · ${acct?.name ?? 'Account'}`
                          : (acct?.name ?? 'Account');
                    }
                  }
                  const metaLine = e.place ? `${sourceLabel} · ${e.place}` : sourceLabel;

                  return (
                    <button
                      key={`exp-${e.id}`}
                      type="button"
                      onClick={() => onEdit({ mode: 'edit-expense', expense: e })}
                      className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryBadge kind={e.category} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate flex items-center gap-1.5">
                            <span className="truncate">{e.description}</span>
                            {val?.isEstimated && (
                              <AlertTriangle className="w-3 h-3 text-warn shrink-0" />
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">{metaLine}</div>
                        </div>
                      </div>

                      <div className="text-right font-amount shrink-0">
                        <div className="text-xs font-bold">
                          {formatMoney(e.share, e.currency)}
                        </div>
                        <div className="text-xs">
                          {e.paidBy === 'friend' ? (
                            <span className="text-owe font-semibold">
                              I owe {formatMoney(e.share, e.currency, { compact: true })}
                            </span>
                          ) : owedMinor > 0 ? (
                            <span className="text-owed font-semibold">
                              Owed +{formatMoney(owedMinor, e.currency, { compact: true })}
                            </span>
                          ) : val ? (
                            <span className="text-muted-foreground">
                              {val.isEstimated ? '~' : ''}
                              {formatSGD(val.shareSGD)}
                            </span>
                          ) : null}
                        </div>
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
                      className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryBadge kind={isFund ? 'exchange' : 'convertBack'} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            {isFund ? 'Wallet exchange' : 'Convert back'}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {isFund
                              ? `${formatMoney(t.homeAmount, t.homeCurrency)} → ${w?.name ?? 'Wallet'}`
                              : `${w?.name ?? 'Wallet'} → ${formatMoney(t.homeAmount, t.homeCurrency)}`}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-amount shrink-0">
                        <div className={`text-xs font-bold ${isFund ? '' : 'text-owed'}`}>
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
                      className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryBadge kind="check" size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">Balance check</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {w?.name ?? 'Wallet'} · Counted
                          </div>
                        </div>
                      </div>
                      <div className="font-amount text-xs font-bold shrink-0">
                        {formatMoney(c.counted, w?.currency ?? 'VND')}
                      </div>
                    </button>
                  );
                }

                const s = entry.item;
                const sgd = toSGD(s.amount, s.currency, trip.rates, s.rateOverride);
                const isRec = s.direction === 'received';
                const clearedSummary =
                  s.cleared && s.cleared.length > 0
                    ? `Clears ${s.cleared
                        .map((item) =>
                          formatMoney(Math.abs(item.amount), item.currency, { compact: true }),
                        )
                        .join(' · ')}`
                    : null;
                const settlementMeta = [clearedSummary, s.note].filter(Boolean).join(' · ');
                return (
                  <button
                    key={`st-${s.id}`}
                    type="button"
                    onClick={() => onEdit({ mode: 'edit-settlement', settlement: s })}
                    className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge kind="settlement" size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          Settlement {isRec ? 'received' : 'paid'}
                        </div>
                        {settlementMeta && (
                          <div className="text-xs text-muted-foreground truncate">
                            {settlementMeta}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right font-amount shrink-0">
                      <div className={`text-xs font-bold ${isRec ? 'text-owed' : 'text-owe'}`}>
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
