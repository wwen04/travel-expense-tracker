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
import { EASE_OUT_EXPO } from '@/components/ui/MotionPrimitives';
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
import { getWalletFinish, type TripPalette } from '@/lib/palettes';

interface WalletsTabProps {
  tripData: TripData;
  ledger: TripLedger;
  tripStatus: TripStatus;
  palette: TripPalette;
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
  palette,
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
        .filter(
          (e) =>
            e.paidBy === 'me' && e.payment?.method === 'wallet' && e.payment.walletId === activeWalletId,
        )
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
      <div className="meridian-card rounded-[26px] p-8 text-center space-y-4 mt-2 max-w-md mx-auto">
        <div className="w-14 h-14 rounded-[20px] bg-primary-soft text-primary flex items-center justify-center mx-auto">
          <WalletIcon className="w-7 h-7" />
        </div>
        <h2 className="text-base font-extrabold tracking-tight">No wallets yet</h2>
        <Button size="md" onClick={() => onOpenSheet({ mode: 'new-wallet' })}>
          <Plus className="w-4 h-4" />
          New wallet
        </Button>
      </div>
    );
  }

  const ws = activeWalletState;
  const { wallet } = ws;
  const finish = getWalletFinish(wallet, activeIndex);
  const walletCount = ledger.wallets.length;
  const peekCount = Math.min(2, Math.max(0, walletCount - 1));
  const nextFinish1 =
    peekCount >= 1
      ? getWalletFinish(
          ledger.wallets[(activeIndex + 1) % walletCount].wallet,
          (activeIndex + 1) % walletCount,
        )
      : null;
  const nextFinish2 =
    peekCount >= 2
      ? getWalletFinish(
          ledger.wallets[(activeIndex + 2) % walletCount].wallet,
          (activeIndex + 2) % walletCount,
        )
      : null;

  const balanceLabel =
    tripStatus === 'done'
      ? 'Leftover kept'
      : ws.lastCheck
        ? `In hand · Checked ${formatShortDate(ws.lastCheck.date)}`
        : 'Expected on hand';

  const rateText = ws.effectiveRatePerSGD
    ? `1 SGD = ${ws.effectiveRatePerSGD.toFixed(ws.effectiveRatePerSGD.gte(100) ? 0 : 3)} ${wallet.currency}${ws.rateSource === 'fallback' ? ' · ref.' : ''}`
    : wallet.openingBalance > 0
      ? 'No rate set'
      : 'No exchange yet';

  const buyInMeta =
    fundCountForActive > 0
      ? `${fundCountForActive} exchange${fundCountForActive === 1 ? '' : 's'} · ${rateText}`
      : rateText;

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      {/* Selector Pills (+ New) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mask-fade-x pr-6 pb-0.5">
        {ledger.wallets.map((item, idx) => {
          const isSel = idx === activeIndex;
          const itemFinish = getWalletFinish(item.wallet, idx);
          return (
            <button
              key={item.wallet.id}
              type="button"
              onClick={() => selectIndex(idx)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-[transform,color,background-color] active:scale-95 cursor-pointer ${
                isSel ? 'text-white shadow-sm' : 'meridian-card text-muted-foreground hover:text-foreground'
              }`}
              style={isSel ? { backgroundColor: itemFinish.edgeColor } : undefined}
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
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-subtle text-foreground text-xs font-bold whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </button>
      </div>

      {/* Tactile Multi-Color Stacked Swipeable Wallet Deck */}
      <div className="space-y-3.5">
        <div className={`relative ${peekCount === 2 ? 'pt-3.5' : peekCount === 1 ? 'pt-2' : ''}`}>
          {peekCount === 2 && nextFinish2 && nextFinish1 && (
            <>
              <div
                aria-hidden="true"
                className="absolute top-0 left-7 right-7 h-10 rounded-[22px] opacity-60"
                style={{ backgroundColor: nextFinish2.edgeColor }}
              />
              <div
                aria-hidden="true"
                className="absolute top-1.5 left-3.5 right-3.5 h-10 rounded-[24px] opacity-85"
                style={{ backgroundColor: nextFinish1.edgeColor }}
              />
            </>
          )}
          {peekCount === 1 && nextFinish1 && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-3.5 right-3.5 h-10 rounded-[24px] opacity-85"
              style={{ backgroundColor: nextFinish1.edgeColor }}
            />
          )}

          <AnimatePresence mode="popLayout" initial={false}>
            <m.div
              key={wallet.id}
              initial={{ opacity: 0, x: swipeDir * 20, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: swipeDir * -20, scale: 0.985 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              drag={ledger.wallets.length > 1 ? 'x' : false}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleSwipeEnd}
              className="relative rounded-[26px] p-5 text-center text-white select-none touch-pan-y shadow-xl overflow-hidden"
              style={{ background: finish.bg }}
            >
              <div
                aria-hidden="true"
                className="guilloche-pattern absolute inset-0 pointer-events-none"
              />

              <div className="relative z-10 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
                    style={{ background: 'rgba(255, 255, 255, 0.16)', backdropFilter: 'blur(8px)' }}
                  >
                    {wallet.kind === 'cash' ? (
                      <Banknote className="w-3.5 h-3.5" />
                    ) : (
                      <Smartphone className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {wallet.currency} · {wallet.kind === 'cash' ? 'Cash' : 'App'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSheet({ mode: 'edit-wallet', wallet })}
                    aria-label={`Edit ${wallet.name}`}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition-[transform,background-color] flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="py-1.5 space-y-1.5">
                  <div className="text-xs font-medium text-white/75">{balanceLabel}</div>
                  <div className="font-amount text-[38px] leading-none font-extrabold tracking-tight">
                    {formatMoney(ws.remainingLocal, wallet.currency, { showCode: false })}
                  </div>
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="font-amount font-bold text-white/90">
                      Buy-in {formatSGD(ws.fundedSGD)}
                    </span>
                    {ws.unloggedLocal !== 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-100 text-[11px] font-bold font-amount">
                        {formatMoney(ws.unloggedLocal, wallet.currency, {
                          showCode: false,
                          compact: true,
                        })}{' '}
                        unlogged
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/20 space-y-1 text-xs font-amount text-white/80">
                  <div>{buyInMeta}</div>
                  {(wallet.openingBalance > 0 ||
                    ws.convertedBackSGD.gt(0) ||
                    (tripStatus === 'done' && !ws.leftoverSGD.eq(0))) && (
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5">
                      {wallet.openingBalance > 0 && (
                        <span>
                          Opening:{' '}
                          {formatMoney(wallet.openingBalance, wallet.currency, { compact: true })}
                        </span>
                      )}
                      {ws.convertedBackSGD.gt(0) && (
                        <span className="font-semibold text-emerald-200">
                          Converted back −{formatSGD(ws.convertedBackSGD)}
                        </span>
                      )}
                      {tripStatus === 'done' && !ws.leftoverSGD.eq(0) && (
                        <span>≈ {formatSGD(ws.leftoverSGD)}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </m.div>
          </AnimatePresence>
        </div>

        {/* Interactive Pagination Dots */}
        {ledger.wallets.length > 1 && (
          <div className="flex items-center justify-center gap-1.5">
            {ledger.wallets.map((item, idx) => {
              const dotFinish = getWalletFinish(item.wallet, idx);
              return (
                <button
                  key={item.wallet.id}
                  type="button"
                  onClick={() => selectIndex(idx)}
                  aria-label={`Show ${item.wallet.name}`}
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                    idx === activeIndex ? 'w-6' : 'w-1.5 bg-subtle'
                  }`}
                  style={idx === activeIndex ? { backgroundColor: dotFinish.edgeColor } : undefined}
                />
              );
            })}
          </div>
        )}

        {/* 3 Centered Circular Wallet Actions */}
        <div className="flex items-center justify-center gap-8 pt-1">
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
            <span
              className="w-12 h-12 rounded-full text-white shadow-md flex items-center justify-center"
              style={{ backgroundColor: finish.edgeColor }}
            >
              <ArrowDown className="w-5 h-5" />
            </span>
            <span className="text-xs font-bold">Top up</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSheet({ mode: 'new', tab: 'check', walletId: wallet.id })}
            className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full meridian-card flex items-center justify-center text-foreground">
              <Scale className="w-[18px] h-[18px]" />
            </span>
            <span className="text-xs font-semibold text-muted-foreground">Count cash</span>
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
            <span className="text-xs font-semibold text-muted-foreground">Convert back</span>
          </button>
        </div>
      </div>

      {/* Single-Surface Hairline-Divided Recent Activity */}
      <section className="space-y-2 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold text-muted-foreground">Recent in {wallet.name}</h3>
          <button
            type="button"
            onClick={onOpenEntries}
            className="text-xs font-bold hover:underline cursor-pointer"
            style={{ color: palette.accent }}
          >
            See all
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <div className="meridian-card rounded-[22px] p-5 text-center text-xs text-muted-foreground">
            No transactions in {wallet.name} yet
          </div>
        ) : (
          <div className="meridian-card rounded-[22px] divide-y divide-border overflow-hidden">
            {recentActivity.map((entry) => {
              if (entry.kind === 'expense') {
                const e = entry.item;
                const val = ledger.expenseValuations[e.id];
                const totalPaid = e.payment?.method === 'wallet' ? e.payment.total : e.share;
                const owedMinor = totalPaid - e.share;

                return (
                  <button
                    key={`w-exp-${e.id}`}
                    type="button"
                    onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                    className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge kind={e.category} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{e.description}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {formatShortDate(e.date)}
                          {owedMinor > 0
                            ? ` · Share ${formatMoney(e.share, e.currency, { compact: true })}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-amount shrink-0">
                      <div className="text-xs font-bold">
                        −{formatMoney(totalPaid, e.currency, { showCode: false })}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {owedMinor > 0 ? (
                          <span className="text-owed font-semibold">
                            Owed +
                            {formatMoney(owedMinor, e.currency, { showCode: false, compact: true })}
                          </span>
                        ) : val ? (
                          formatSGD(val.shareSGD)
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              }

              if (entry.kind === 'transfer') {
                const t = entry.item;
                const isFund = t.type === 'fund';
                const sgd = toSGD(t.homeAmount, t.homeCurrency, trip.rates, t.rateOverride);
                const badgeKind: BadgeKind = isFund ? 'exchange' : 'convertBack';

                return (
                  <button
                    key={`w-tr-${t.id}`}
                    type="button"
                    onClick={() => onOpenSheet({ mode: 'edit-transfer', transfer: t })}
                    className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryBadge kind={badgeKind} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {isFund ? 'Exchange' : 'Convert back'}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {formatShortDate(t.date)} ·{' '}
                          {isFund
                            ? `${formatMoney(t.homeAmount, t.homeCurrency)} → ${wallet.name}`
                            : `${wallet.name} → ${formatMoney(t.homeAmount, t.homeCurrency)}`}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-amount shrink-0">
                      <div className={`text-xs font-bold ${isFund ? '' : 'text-owed'}`}>
                        {isFund ? '+' : '−'}
                        {formatMoney(t.localAmount, wallet.currency, { showCode: false })}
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

              const c = entry.item;
              return (
                <button
                  key={`w-bc-${c.id}`}
                  type="button"
                  onClick={() => onOpenSheet({ mode: 'edit-check', check: c })}
                  className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 active:scale-[0.99] transition-[transform,background-color] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryBadge kind="check" size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">Balance check</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {formatShortDate(c.date)} · Counted
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-amount shrink-0">
                    <div className="text-xs font-bold">
                      {formatMoney(c.counted, wallet.currency, { showCode: false })}
                    </div>
                    <div className="text-xs text-muted-foreground">{wallet.currency}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
