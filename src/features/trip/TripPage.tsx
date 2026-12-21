import { ArrowLeft, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useTripLedger } from '@/db';
import { deriveTripStatus } from '@/domain';
import { QuickAddSheet, type QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { todayISO } from '@/lib/dates';
import { EntriesTab } from './EntriesTab';
import { SummaryTab } from './SummaryTab';
import { TripEditorSheet } from './TripEditorSheet';
import { WalletsTab } from './WalletsTab';

type TripTab = 'wallets' | 'entries' | 'summary';

export function TripPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, data, ledger, accounts } = useTripLedger(tripId);

  const [editTripOpen, setEditTripOpen] = useState(false);
  const [sheetTarget, setSheetTarget] = useState<QuickAddTarget | null>(null);

  if (loading) {
    return (
      <div className="min-h-dvh bg-background text-foreground p-4">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="h-12 rounded-xl bg-surface border border-border animate-pulse" />
          <div className="h-40 rounded-2xl bg-surface border border-border animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data || !ledger) {
    return (
      <div className="min-h-dvh bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl bg-surface border border-border p-6 text-center space-y-3">
          <div className="text-base font-bold">Trip not found</div>
          <p className="text-xs text-muted-foreground">
            This trip may have been deleted or belongs to a different backup.
          </p>
          <Button onClick={() => navigate('/')}>Back to Trips</Button>
        </div>
      </div>
    );
  }

  const { trip } = data;
  const tripStatus = deriveTripStatus(trip, todayISO());
  const isOngoing = tripStatus === 'ongoing';

  // Status-aware tab order and default tab
  const orderedTabs: { id: TripTab; label: string }[] = isOngoing
    ? [
        { id: 'wallets', label: 'Wallets' },
        { id: 'entries', label: 'Entries' },
        { id: 'summary', label: 'Summary' },
      ]
    : [
        { id: 'summary', label: 'Summary' },
        { id: 'entries', label: 'Entries' },
        { id: 'wallets', label: 'Wallets' },
      ];

  const defaultTab: TripTab = isOngoing ? 'wallets' : 'summary';
  const rawTab = searchParams.get('tab');
  const activeTab: TripTab =
    rawTab === 'wallets' || rawTab === 'moneyflow'
      ? 'wallets'
      : rawTab === 'entries'
        ? 'entries'
        : rawTab === 'summary'
          ? 'summary'
          : defaultTab;

  function setTab(next: TripTab) {
    setSearchParams({ tab: next }, { replace: true });
  }

  const routeSubtitle =
    trip.places && trip.places.length > 0
      ? `${trip.places.join(' → ')} · ${trip.unitSize} pax`
      : `${trip.unitSize} pax${trip.isGroupTrip ? ' · Group' : ''}`;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Sticky Header + Status-Aware Tabs */}
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground py-1 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Trips
            </button>
            <div className="text-center min-w-0 flex-1">
              <h1 className="text-sm font-bold truncate">
                {trip.emoji ? `${trip.emoji} ` : ''}
                {trip.name}
              </h1>
              <div className="text-[11px] text-muted-foreground truncate">{routeSubtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setEditTripOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-subtle text-xs font-semibold hover:opacity-85 cursor-pointer shrink-0"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-subtle text-xs font-semibold">
            {orderedTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-4 pb-28">
        {activeTab === 'wallets' && (
          <WalletsTab
            tripData={data}
            accounts={accounts}
            ledger={ledger}
            tripStatus={tripStatus}
            onOpenSheet={(target) => setSheetTarget(target)}
            onOpenSummary={() => setTab('summary')}
          />
        )}

        {activeTab === 'summary' && (
          <SummaryTab
            tripData={data}
            accounts={accounts}
            ledger={ledger}
            tripStatus={tripStatus}
            onOpenWallets={() => setTab('wallets')}
            onOpenSheet={(target) => setSheetTarget(target)}
            onEditTrip={() => setEditTripOpen(true)}
          />
        )}

        {activeTab === 'entries' && (
          <EntriesTab
            tripData={data}
            accounts={accounts}
            ledger={ledger}
            onEdit={(target) => setSheetTarget(target)}
            onAddNew={() => setSheetTarget({ mode: 'new', tab: 'expense' })}
          />
        )}
      </main>

      {/* Thumb-Zone Floating Action Button */}
      <button
        type="button"
        onClick={() => setSheetTarget({ mode: 'new', tab: 'expense' })}
        aria-label="Quick add entry"
        className="fixed bottom-6 right-5 z-30 w-14 h-14 rounded-2xl bg-primary text-primary-foreground shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="w-7 h-7" />
      </button>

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
      />
    </div>
  );
}
