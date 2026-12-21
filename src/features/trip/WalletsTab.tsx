import {
  ArrowDown,
  ArrowUp,
  Banknote,
  Pencil,
  Plus,
  Scale,
  Smartphone,
  Wallet as WalletIcon,
} from 'lucide-react';
import { AnimatePresence, m, type PanInfo } from 'motion/react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CategoryBadge, type BadgeKind } from '@/components/ui/CategoryBadge';
import { EASE_OUT_EXPO, staggerDelay } from '@/components/ui/MotionPrimitives';
import {
  formatMoney,
  formatSGD,
  toSGD,
  type BalanceCheck,
  type Expense,
  type ISODate,
  type Transfer,
  type TripData,
  type TripLedger,
  type TripStatus,
} from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { formatShortDate } from '@/lib/dates';

interface WalletsTabProps {
  tripData: TripData;
  ledger: TripLedger;
  tripStatus: TripStatus;
  onOpenSheet: (target: QuickAddTarget) => void;
  onOpenEntries: () => void;
}

type WalletActivityItem =
  | { kind: 'expense'; date: ISODate; createdAt: number; item: Expense }
  | { kind: 'transfer'; date: ISODate; createdAt: number; item: Transfer }
  | { kind: 'check'; date: ISODate; createdAt: number; item: BalanceCheck };

export function WalletsTab({
  tripData,
  ledger,
  tripStatus,
  onOpenSheet,
  onOpenEntries,
}: WalletsTabProps) {
  const { trip, transfers, expenses, balanceChecks } = tripData;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [swipeDir, setSwipeDir] = useState<1 | -1>(1);

  const activeIndex = useMemo(() => {
    if (ledger.wallets.length === 0) return 0;
    if (!selectedId) return 0;
    const idx = ledger.wallets.findIndex((w) => w.wallet.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [ledger.wallets, selectedId]);

  const activeWalletState = ledger.wallets[activeIndex];
  const activeWalletId = activeWalletState?.wallet.id;

  const fundCountForActive = useMemo(() => {
    if (!activeWalletId) return 0;
    return transfers.filter((t) => t.walletId === activeWalletId && t.type === 'fund').length;
  }, [transfers, activeWalletId]);

  const recentActivity = useMemo<WalletActivityItem[]>(() => {
    if (!activeWalletId) return [];
    const list: WalletActivityItem[] = [
      ...expenses
        .filter((e) => e.paidBy === 'me' && e.payment?.method === 'wallet' && e.payment.walletId === activeWalletId)
        .map((item) => ({ kind: 'expense' as const, date: item.date, createdAt: item.createdAt, item })),
      ...transfers
        .filter((t) => t.walletId === activeWalletId)
        .map((item) => ({ kind: 'transfer' as const, date: item.date, createdAt: item.createdAt, item })),
      ...balanceChecks
        .filter((c) => c.walletId === activeWalletId)
        .map((item) => ({ kind: 'check' as const, date: item.date, createdAt: item.createdAt, item })),
    ];
    list.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.createdAt - a.createdAt;
    });
    return list.slice(0, 5);
  }, [activeWalletId, expenses, transfers, balanceChecks]);

  function selectIndex(nextIdx: number) {
    if (nextIdx < 0 || nextIdx >= ledger.wallets.length) return;
    setSwipeDir(nextIdx >= activeIndex ? 1 : -1);
    setSelectedId(ledger.wallets[nextIdx].wallet.id);
  }

  function handleSwipeEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.x < -42 || info.velocity.x < -300) {
      if (activeIndex < ledger.wallets.length - 1) selectIndex(activeIndex + 1);
    } else if (info.offset.x > 42 || info.velocity.x > 300) {
      if (activeIndex > 0) selectIndex(activeIndex - 1);
    }
  }

  if (ledger.wallets.length === 0 || !activeWalletState) {
    return (
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
        className="meridian-card rounded-[28px] p-8 text-center space-y-4 mt-2"
      >
        <div className="w-14 h-14 rounded-[20px] bg-primary-soft text-primary flex items-center justify-center mx-auto">
          <WalletIcon className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-extrabold tracking-tight">No wallets yet</h2>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
            Create a cash pocket or multi-currency app wallet (Revolut, YouTrip, Wise) to track
            balances, total buy-in, and recent wallet activity.
          </p>
        </div>
        <Button size="md" onClick={() => onOpenSheet({ mode: 'new-wallet' })}>
          <Plus className="w-4 h-4" />
          Create First Wallet
        </Button>
      </m.div>
    );
  }

  const ws = activeWalletState;
  const { wallet } = ws;

  const balanceLabel =
    tripStatus === 'done'
      ? 'Leftover (kept)'
      : ws.lastCheck
        ? `In hand · Checked ${formatShortDate(ws.lastCheck.date)}`
        : 'Expected on hand';

  const rateText = ws.effectiveRatePerSGD
    ? `1 SGD = ${ws.effectiveRatePerSGD.toFixed(ws.effectiveRatePerSGD.gte(100) ? 0 : 3)} ${wallet.currency}`
    : wallet.openingBalance > 0 && ws.netCostSGD.eq(0)
      ? 'Carried over (SGD 0 cost)'
      : 'No exchange logged yet';

  const buyInMeta =
    fundCountForActive > 0
      ? `${fundCountForActive} exchange${fundCountForActive === 1 ? '' : 's'} · ${rateText}`
      : rateText;

  return (
    <div className="space-y-5">
      {/* Compact Selector Pills (+ New) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ledger.wallets.map((item, idx) => {
          const isSel = idx === activeIndex;
          return (
            <button
              key={item.wallet.id}
              type="button"
              onClick={() => selectIndex(idx)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                isSel
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'meridian-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {item.wallet.kind === 'cash' ? (
                <Banknote className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{item.wallet.name}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onOpenSheet({ mode: 'new-wallet' })}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-primary-soft text-primary text-xs font-bold whitespace-nowrap active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </button>
      </div>

      {/* Centered Stacked Swipeable Wallet Card Deck */}
      <div className="space-y-3.5">
        <div className="relative pt-3">
          {/* Subtle stacked cards peeking behind when > 1 wallet */}
          {ledger.wallets.length > 1 && (
            <>
              <div
                aria-hidden="true"
                className="absolute top-0 left-7 right-7 h-10 rounded-[24px] bg-subtle border border-border opacity-60"
              />
              <div
                aria-hidden="true"
                className="absolute top-1.5 left-3.5 right-3.5 h-10 rounded-[26px] meridian-card opacity-85"
              />
            </>
          )}

          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={wallet.id}
              initial={{ opacity: 0, x: swipeDir * 22, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: swipeDir * -22, scale: 0.985 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              drag={ledger.wallets.length > 1 ? 'x' : false}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleSwipeEnd}
              className="relative rounded-[28px] p-5 text-center space-y-3.5 select-none touch-pan-y"
              style={{
                background:
                  wallet.kind === 'cash' ? 'var(--wallet-cash)' : 'var(--wallet-app)',
                border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              {/* Card Top Row */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-border text-[11px] font-bold">
                  {wallet.kind === 'cash' ? (
                    <Banknote className="w-3.5 h-3.5 text-primary" />
                  ) : (
                    <Smartphone className="w-3.5 h-3.5 text-primary" />
                  )}
                  <span>
                    {wallet.currency} · {wallet.kind === 'cash' ? 'Cash' : 'App'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onOpenSheet({ mode: 'edit-wallet', wallet })}
                  aria-label={`Edit ${wallet.name}`}
                  className="w-8 h-8 rounded-full bg-surface border border-border text-muted-foreground hover:text-foreground active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Hero Centered Balance & Total Buy-In */}
              <div className="py-1.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-muted-foreground">
                  {balanceLabel}
                </div>
                <div className="font-amount text-[38px] leading-none font-extrabold tracking-tight">
                  {formatMoney(ws.remainingLocal, wallet.currency, { showCode: false })}
                </div>
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="font-money font-bold">
                    Buy-in {formatSGD(ws.fundedSGD)}
                  </span>
                  {ws.unloggedLocal !== 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-warn-soft text-warn text-[10px] font-bold font-money">
                      {formatMoney(ws.unloggedLocal, wallet.currency, {
                        showCode: false,
                        compact: true,
                      })}{' '}
                      unlogged
                    </span>
                  )}
                </div>
              </div>

              {/* Rate, Opening & Convert-back Footer */}
              <div className="pt-3 border-t border-border space-y-1 text-[11px] font-money text-muted-foreground">
                <div>{buyInMeta}</div>
                {(wallet.openingBalance > 0 || ws.convertedBackSGD.gt(0) || (tripStatus === 'done' && !ws.leftoverSGD.eq(0))) && (
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5">
                    {wallet.openingBalance > 0 && (
                      <span>
                        Opening:{' '}
                        {formatMoney(wallet.openingBalance, wallet.currency, { compact: true })}
                      </span>
                    )}
                    {ws.convertedBackSGD.gt(0) && (
                      <span className="font-semibold text-owed">
                        Converted back −{formatSGD(ws.convertedBackSGD)}
                      </span>
                    )}
                    {tripStatus === 'done' && !ws.leftoverSGD.eq(0) && (
                      <span>≈ {formatSGD(ws.leftoverSGD)}</span>
                    )}
                  </div>
                )}
              </div>
            </m.div>
          </AnimatePresence>
        </div>

        {/* View-Only Pagination Dots */}
        {ledger.wallets.length > 1 && (
          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            {ledger.wallets.map((item, idx) => (
              <span
                key={item.wallet.id}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === activeIndex ? 'w-5 bg-primary' : 'w-1.5 bg-subtle'
                }`}
              />
            ))}
          </div>
        )}

        {/* 3 Centered Circular Wallet Actions */}
        <div className="flex items-center justify-center gap-7 pt-1">
          <button
            type="button"
            onClick={() =>
              onOpenSheet({
                mode: 'new',
                tab: 'exchange',
                walletId: wallet.id,
                transferType: 'fund',
              })
            }
            className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-md flex items-center justify-center">
              <ArrowDown className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-bold">Top up</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSheet({ mode: 'new', tab: 'check', walletId: wallet.id })}
            className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full meridian-card flex items-center justify-center text-foreground">
              <Scale className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[11px] font-bold text-muted-foreground">Count cash</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenSheet({
                mode: 'new',
                tab: 'exchange',
                walletId: wallet.id,
                transferType: 'convertBack',
              })
            }
            className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full meridian-card flex items-center justify-center text-foreground">
              <ArrowUp className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-bold text-muted-foreground">Convert back</span>
          </button>
        </div>
      </div>

      {/* Recent Transactions Under Selected Wallet */}
      <section className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-extrabold tracking-tight">Recent in {wallet.name}</h3>
          <button
            type="button"
            onClick={onOpenEntries}
            className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
          >
            See all →
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <div className="meridian-card rounded-[22px] p-5 text-center text-xs text-muted-foreground">
            No transactions recorded in {wallet.name} yet. Tap <strong>Top up</strong> or the{' '}
            <strong>+</strong> button to log one.
          </div>
        ) : (
          <div className="space-y-2">
            {recentActivity.map((entry, idx) => {
              if (entry.kind === 'expense') {
                const e = entry.item;
                const val = ledger.expenseValuations[e.id];
                const totalPaid = e.payment?.method === 'wallet' ? e.payment.total : e.share;
                const owedMinor = totalPaid - e.share;

                return (
                  <m.button
                    key={`w-exp-${e.id}`}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                    onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                    className="w-full text-left meridian-card rounded-[20px] p-3 flex items-center justify-between gap-2.5 active:scale-[0.985] transition-transform cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge kind={e.category} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{e.description}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {formatShortDate(e.date)}
                          {owedMinor > 0
                            ? ` · Share ${formatMoney(e.share, e.currency, { compact: true })}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-amount shrink-0">
                      <div className="text-xs font-extrabold">
                        −{formatMoney(totalPaid, e.currency, { showCode: false })}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {owedMinor > 0 ? (
                          <span className="text-owed font-bold">
                            Owed +{formatMoney(owedMinor, e.currency, { showCode: false, compact: true })}
                          </span>
                        ) : val ? (
                          formatSGD(val.shareSGD)
                        ) : null}
                      </div>
                    </div>
                  </m.button>
                );
              }

              if (entry.kind === 'transfer') {
                const t = entry.item;
                const isFund = t.type === 'fund';
                const sgd = toSGD(t.homeAmount, t.homeCurrency, trip.rates, t.rateOverride);
                const badgeKind: BadgeKind = isFund ? 'exchange' : 'convertBack';

                return (
                  <m.button
                    key={`w-tr-${t.id}`}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                    onClick={() => onOpenSheet({ mode: 'edit-transfer', transfer: t })}
                    className="w-full text-left meridian-card rounded-[20px] p-3 flex items-center justify-between gap-2.5 active:scale-[0.985] transition-transform cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge kind={badgeKind} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">
                          {isFund ? 'Wallet Exchange' : 'Convert Back'}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {formatShortDate(t.date)} ·{' '}
                          {isFund
                            ? `${formatMoney(t.homeAmount, t.homeCurrency)} → ${wallet.name}`
                            : `${wallet.name} → ${formatMoney(t.homeAmount, t.homeCurrency)}`}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-amount shrink-0">
                      <div className={`text-xs font-extrabold ${isFund ? '' : 'text-owed'}`}>
                        {isFund ? '+' : '−'}
                        {formatMoney(t.localAmount, wallet.currency, { showCode: false })}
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

              const c = entry.item;
              return (
                <m.button
                  key={`w-bc-${c.id}`}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: staggerDelay(idx), ease: EASE_OUT_EXPO }}
                  onClick={() => onOpenSheet({ mode: 'edit-check', check: c })}
                  className="w-full text-left meridian-card rounded-[20px] p-3 flex items-center justify-between gap-2.5 active:scale-[0.985] transition-transform cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryBadge kind="check" size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">Balance Check</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {formatShortDate(c.date)} · Counted in hand
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-amount shrink-0">
                    <div className="text-xs font-extrabold">
                      {formatMoney(c.counted, wallet.currency, { showCode: false })}
                    </div>
                    <div className="text-[11px] text-muted-foreground">{wallet.currency}</div>
                  </div>
                </m.button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
