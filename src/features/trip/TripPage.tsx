import {
  ChevronLeft,
  Pencil,
  PieChart,
  Plus,
  ReceiptText,
  Scale,
  Wallet as WalletIcon,
} from 'lucide-react';
import { m } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { EASE_OUT_EXPO } from '@/components/ui/MotionPrimitives';
import { SplitSGD } from '@/components/ui/SplitMoney';
import { useTripLedger } from '@/db';
import { deriveTripStatus, formatSGD } from '@/domain';
import { QuickAddSheet, type QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { todayISO } from '@/lib/dates';
import { getTripPalette } from '@/lib/palettes';
import { BalanceTab } from './BalanceTab';
import { EntriesTab } from './EntriesTab';
import { SpendingTab } from './SpendingTab';
import { TripEditorSheet } from './TripEditorSheet';
import { WalletsTab } from './WalletsTab';

type TripTab = 'wallets' | 'entries' | 'spending' | 'balance';

export function TripPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, data, ledger, accounts } = useTripLedger(tripId);

  const [editTripOpen, setEditTripOpen] = useState(false);
  const [sheetTarget, setSheetTarget] = useState<QuickAddTarget | null>(null);

  const trip = data?.trip;
  const tripStatus = trip ? deriveTripStatus(trip, todayISO()) : 'planned';
  const isOngoing = tripStatus === 'ongoing';
  const isDone = tripStatus === 'done';

  const defaultTab: TripTab = isOngoing ? 'wallets' : 'spending';
  const rawTab = searchParams.get('tab');
  const activeTab: TripTab =
    rawTab === 'wallets'
      ? 'wallets'
      : rawTab === 'entries'
        ? 'entries'
        : rawTab === 'spending' || rawTab === 'summary'
          ? 'spending'
          : rawTab === 'balance' || rawTab === 'moneyflow'
            ? 'balance'
            : defaultTab;

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [activeTab, tripId]);

  const balanceAttentionCount = useMemo(() => {
    if (!data || !ledger) return 0;
    let count = ledger.estimated.count + ledger.warnings.length;
    if (!ledger.group.isSettled) count += 1;
    if (isDone) {
      const unconfirmed = ledger.wallets.filter((ws) => {
        if (ws.remainingLocal <= 0) return false;
        if (!ws.lastCheck) return true;
        if (data.trip.endDate && ws.lastCheck.date < data.trip.endDate) return true;
        return false;
      });
      count += unconfirmed.length;
    }
    return count;
  }, [data, ledger, isDone]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-background text-foreground p-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="h-12 rounded-2xl meridian-card animate-pulse" />
          <div className="h-44 rounded-[28px] meridian-card animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data || !ledger || !trip) {
    return (
      <div className="min-h-dvh bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-sm w-full meridian-card rounded-[28px] p-6 text-center space-y-3">
          <div className="text-base font-extrabold">Trip not found</div>
          <Button onClick={() => navigate('/')}>Back to Trips</Button>
        </div>
      </div>
    );
  }

  function setTab(next: TripTab) {
    setSearchParams({ tab: next }, { replace: true });
  }

  const palette = getTripPalette(trip);
  const hasHero = activeTab === 'spending' || activeTab === 'balance';
  const unitSize = Math.max(1, trip.unitSize || 1);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {hasHero ? (
        <header
          className="rounded-b-[32px] pb-10 text-white relative overflow-hidden"
          style={{ background: palette.heroBg }}
        >
          <div className="topo-pattern absolute inset-0 pointer-events-none" aria-hidden="true" />

          <div className="relative z-10 max-w-3xl mx-auto px-4 pt-3 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold active:scale-95 transition-[transform,background-color] cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                Trips
              </button>
              <h1 className="text-sm font-extrabold tracking-tight truncate text-center flex-1">
                {trip.emoji ? `${trip.emoji} ` : ''}
                {trip.name}
              </h1>
              <button
                type="button"
                onClick={() => setEditTripOpen(true)}
                aria-label="Edit trip"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition-[transform,background-color] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>

            {activeTab === 'spending' ? (
              <div className="text-center space-y-1 pt-0.5">
                <div className="text-xs font-medium text-white/80">
                  {isDone ? 'Total spending' : 'Spent so far'} · {unitSize} pax
                </div>
                <div>
                  <SplitSGD sgd={ledger.spending.spentSoFarSGD} className="text-[38px]" />
                </div>
              </div>
            ) : (
              <div className="text-center space-y-1 pt-0.5">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
                  <span>{isDone ? 'Trip total (net out)' : 'Total money out'}</span>
                  {ledger.estimated.count > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-100 border border-amber-200/30 text-[11px] font-bold">
                      {ledger.estimated.count} est.
                    </span>
                  )}
                </div>
                <div>
                  <SplitSGD sgd={ledger.totalSGD} className="text-[38px]" />
                </div>
                {!isDone && ledger.spending.leftoverSGD.gt(0) && (
                  <div className="text-xs text-white/75 font-amount">
                    Includes {formatSGD(ledger.spending.leftoverSGD)} cash on hand
                  </div>
                )}
              </div>
            )}
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-md">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] py-1.5 cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              Trips
            </button>
            <h1 className="text-sm font-extrabold tracking-tight truncate text-center flex-1">
              {trip.emoji ? `${trip.emoji} ` : ''}
              {trip.name}
            </h1>
            <button
              type="button"
              onClick={() => setEditTripOpen(true)}
              aria-label="Edit trip"
              className="w-8 h-8 rounded-full bg-subtle text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>
      )}

      {/* Main Content: zero-blank-frame instant cross-slide */}
      <main
        className={`max-w-3xl mx-auto px-4 pb-32 ${hasHero ? '-mt-5 relative z-10' : 'pt-2'}`}
      >
        <m.div
          key={activeTab}
          initial={{ opacity: 0, y: 7 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
        >
          {activeTab === 'wallets' && (
            <WalletsTab
              tripData={data}
              ledger={ledger}
              tripStatus={tripStatus}
              palette={palette}
              onOpenSheet={(target) => setSheetTarget(target)}
              onOpenEntries={() => setTab('entries')}
            />
          )}

          {activeTab === 'entries' && (
            <EntriesTab
              tripData={data}
              accounts={accounts}
              ledger={ledger}
              palette={palette}
              onEdit={(target) => setSheetTarget(target)}
              onAddNew={() => setSheetTarget({ mode: 'new', tab: 'expense' })}
            />
          )}

          {activeTab === 'spending' && (
            <SpendingTab
              tripData={data}
              ledger={ledger}
              palette={palette}
              onOpenSheet={(target) => setSheetTarget(target)}
            />
          )}

          {activeTab === 'balance' && (
            <BalanceTab
              tripData={data}
              accounts={accounts}
              ledger={ledger}
              tripStatus={tripStatus}
              onOpenSheet={(target) => setSheetTarget(target)}
              onEditTrip={() => setEditTripOpen(true)}
            />
          )}
        </m.div>
      </main>

      {/* Subtle bottom fade + floating dock */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 inset-x-0 h-24 pointer-events-none z-20"
        style={{
          background: 'linear-gradient(to top, var(--bg) 32%, transparent 100%)',
        }}
      />

      <nav
        aria-label="Trip sections"
        className="fixed bottom-3 left-3 right-3 z-30 pointer-events-none pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-md mx-auto pointer-events-auto meridian-dock rounded-[26px] px-2 py-1.5 shadow-xl grid grid-cols-5 items-center">
          <DockTabButton
            active={activeTab === 'wallets'}
            accent={palette.accent}
            label="Wallets"
            onClick={() => setTab('wallets')}
            icon={<WalletIcon className="w-[18px] h-[18px]" />}
          />
          <DockTabButton
            active={activeTab === 'entries'}
            accent={palette.accent}
            label="Entries"
            onClick={() => setTab('entries')}
            icon={<ReceiptText className="w-[18px] h-[18px]" />}
          />

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setSheetTarget({ mode: 'new', tab: 'expense' })}
              aria-label="Quick add entry"
              className="-mt-5 w-[52px] h-[52px] rounded-2xl text-white shadow-lg flex items-center justify-center ring-4 ring-background active:scale-92 transition-transform cursor-pointer"
              style={{ background: palette.badgeBg }}
            >
              <Plus className="w-6 h-6" strokeWidth={2.6} />
            </button>
          </div>

          <DockTabButton
            active={activeTab === 'spending'}
            accent={palette.accent}
            label="Spending"
            onClick={() => setTab('spending')}
            icon={<PieChart className="w-[18px] h-[18px]" />}
          />
          <DockTabButton
            active={activeTab === 'balance'}
            accent={palette.accent}
            label="Balance"
            onClick={() => setTab('balance')}
            icon={<Scale className="w-[18px] h-[18px]" />}
            badgeCount={balanceAttentionCount}
          />
        </div>
      </nav>

      <TripEditorSheet
        open={editTripOpen}
        onClose={() => setEditTripOpen(false)}
        trip={trip}
        onDeleted={() => navigate('/')}
      />

      <QuickAddSheet
        target={sheetTarget}
        onClose={() => setSheetTarget(null)}
        tripData={data}
        accounts={accounts}
        ledger={ledger}
        palette={palette}
      />
    </div>
  );
}

function DockTabButton({
  active,
  accent,
  label,
  icon,
  badgeCount = 0,
  onClick,
}: {
  active: boolean;
  accent: string;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl active:scale-95 transition-[transform,color] cursor-pointer"
      style={{ color: active ? accent : 'var(--muted)' }}
    >
      <div className="relative">
        {icon}
        {badgeCount > 0 && (
          <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-white text-[9px] font-extrabold flex items-center justify-center">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </div>
      <span className="text-[11px] font-bold mt-0.5">{label}</span>
    </button>
  );
}
