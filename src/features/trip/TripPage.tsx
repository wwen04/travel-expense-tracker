import { ArrowLeft, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useTripLedger } from '@/db';
import { formatSGD } from '@/domain';
import { QuickAddSheet, type QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { EntriesTab } from './EntriesTab';
import { TripEditorSheet } from './TripEditorSheet';

type TripTab = 'summary' | 'moneyflow' | 'entries';

export function TripPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, data, ledger, accounts } = useTripLedger(tripId);

  const [editTripOpen, setEditTripOpen] = useState(false);
  const [sheetTarget, setSheetTarget] = useState<QuickAddTarget | null>(null);

  const rawTab = searchParams.get('tab');
  const activeTab: TripTab =
    rawTab === 'summary' || rawTab === 'moneyflow' || rawTab === 'entries' ? rawTab : 'summary';

  function setTab(next: TripTab) {
    setSearchParams({ tab: next }, { replace: true });
  }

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
  const routeSubtitle =
    trip.places && trip.places.length > 0
      ? `${trip.places.join(' → ')} · ${trip.unitSize} pax`
      : `${trip.unitSize} pax${trip.isGroupTrip ? ' · Group' : ''}`;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Sticky Header + Tabs */}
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
            {(
              [
                { id: 'summary', label: 'Summary' },
                { id: 'moneyflow', label: 'Money Flow' },
                { id: 'entries', label: 'Entries' },
              ] as { id: TripTab; label: string }[]
            ).map((t) => (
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
        {activeTab === 'summary' && (
          <div className="rounded-2xl bg-surface border border-border p-5 space-y-3">
            <div className="text-xs text-muted-foreground">Trip Cost (excl. shopping)</div>
            <div className="font-money text-2xl font-bold">{formatSGD(ledger.tripCostSGD)}</div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border text-xs">
              <div>
                <div className="text-muted-foreground">Incl. Shopping</div>
                <div className="font-money font-bold mt-0.5">{formatSGD(ledger.totalSGD)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Per Person</div>
                <div className="font-money font-bold mt-0.5">{formatSGD(ledger.perPersonSGD)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Per Day</div>
                <div className="font-money font-bold mt-0.5">
                  {ledger.perDaySGD ? formatSGD(ledger.perDaySGD) : '—'}
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground pt-1">
              Full category charts and daily breakdown will be added in Phase 5.
            </p>
          </div>
        )}

        {activeTab === 'moneyflow' && (
          <div className="rounded-2xl bg-surface border border-border p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">Wallets &amp; Money Flow</div>
              <Button
                variant="soft"
                size="sm"
                onClick={() => setSheetTarget({ mode: 'new', tab: 'exchange' })}
              >
                + Exchange
              </Button>
            </div>
            <div className="text-xs text-muted-foreground">
              {ledger.wallets.length} wallet(s) · Net money out:{' '}
              <span className="font-money font-bold text-foreground">
                {formatSGD(ledger.totalSGD)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Full wallet cards, estimated card queue, Splitwise group panel, and reconciliation
              proof will be added in Phase 5.
            </p>
          </div>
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
