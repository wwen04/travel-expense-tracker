import { AlertTriangle, MapPin, Plus, Settings, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useBoardTrips, type BoardTripItem } from '@/db';
import { deriveTripStatus, formatSGD, type TripStatus } from '@/domain';
import { BackupReminder } from '@/features/backup/BackupReminder';
import { TripEditorSheet } from '@/features/trip/TripEditorSheet';
import { formatDateRange, todayISO } from '@/lib/dates';

const COLUMNS: { status: TripStatus; label: string; emptyHint: string }[] = [
  { status: 'planned', label: 'Planned', emptyHint: 'Early flights and upcoming trips live here.' },
  { status: 'ongoing', label: 'Ongoing', emptyHint: 'Active trips appear here automatically.' },
  { status: 'done', label: 'Done', emptyHint: 'Past trips for reference and budgeting.' },
];

function TripCard({
  item,
  status,
  onOpen,
}: {
  item: BoardTripItem;
  status: TripStatus;
  onOpen: () => void;
}) {
  const { trip, ledger } = item;
  const routeText = trip.places && trip.places.length > 0 ? trip.places.join(' → ') : null;
  const isDone = status === 'done';
  const amount = isDone ? ledger.totalSGD : ledger.spending.spentSoFarSGD;
  const amountLabel = isDone ? 'Trip total' : 'Spent so far';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left rounded-2xl bg-surface border border-border p-4 space-y-3 hover:border-primary/50 active:scale-[0.99] transition-all shadow-2xs cursor-pointer"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-subtle flex items-center justify-center text-xl shrink-0">
            {trip.emoji ?? '✈️'}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{trip.name}</div>
            <div className="text-xs text-muted-foreground">
              {formatDateRange(trip.startDate, trip.endDate)}
            </div>
          </div>
        </div>
        {ledger.estimated.count > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-warn-soft text-warn shrink-0">
            <AlertTriangle className="w-3 h-3" />
            {ledger.estimated.count} est.
          </span>
        )}
      </div>

      {routeText && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground px-2.5 py-1.5 rounded-lg bg-subtle truncate">
          <MapPin className="w-3.5 h-3.5 shrink-0 text-primary" />
          <span className="truncate">{routeText}</span>
        </div>
      )}

      <div className="flex items-end justify-between pt-0.5">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Users className="w-3.5 h-3.5" />
          <span>{trip.unitSize} pax</span>
          {trip.isGroupTrip && (
            <span className="px-1.5 py-0.5 rounded-md bg-primary-soft text-primary font-semibold text-[11px]">
              Group
            </span>
          )}
        </div>
        <div className="text-right">
          <div className="text-[11px] text-muted-foreground">{amountLabel}</div>
          <div className="font-money text-base font-bold">{formatSGD(amount)}</div>
        </div>
      </div>
    </button>
  );
}

export function BoardPage() {
  const navigate = useNavigate();
  const { loading, items } = useBoardTrips();
  const [selectedTab, setSelectedTab] = useState<TripStatus | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const grouped = useMemo(() => {
    const today = todayISO();
    const map: Record<TripStatus, BoardTripItem[]> = {
      planned: [],
      ongoing: [],
      done: [],
    };
    for (const item of items) {
      const status = deriveTripStatus(item.trip, today);
      map[status].push(item);
    }
    return map;
  }, [items]);

  const activeMobileTab: TripStatus =
    selectedTab ??
    (grouped.ongoing.length > 0
      ? 'ongoing'
      : grouped.planned.length > 0
        ? 'planned'
        : grouped.done.length > 0
          ? 'done'
          : 'planned');

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight">Trips</h1>
            <p className="text-xs text-muted-foreground">Reporting in SGD · Offline Ready</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setEditorOpen(true)}>
              <Plus className="w-4 h-4" />
              New Trip
            </Button>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              aria-label="Settings and Backup"
              className="w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5 space-y-5 pb-16">
        <BackupReminder />

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-surface border border-border animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <section className="rounded-3xl bg-surface border border-border p-8 text-center space-y-4 max-w-md mx-auto mt-8">
            <div className="w-14 h-14 rounded-2xl bg-primary-soft text-primary flex items-center justify-center text-2xl mx-auto">
              ✈️
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">No trips yet</h2>
              <p className="text-xs text-muted-foreground">
                Start a planned or ongoing trip to track wallets, exchanges, card taps, and
                Splitwise group shares in SGD.
              </p>
            </div>
            <Button size="lg" onClick={() => setEditorOpen(true)} className="w-full">
              <Plus className="w-4 h-4" />
              Create Your First Trip
            </Button>
          </section>
        ) : (
          <>
            {/* Mobile segmented tabs (< md) */}
            <div className="md:hidden space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-subtle text-xs font-semibold">
                {COLUMNS.map((col) => {
                  const isActive = activeMobileTab === col.status;
                  return (
                    <button
                      key={col.status}
                      type="button"
                      onClick={() => setSelectedTab(col.status)}
                      className={`py-2 rounded-lg transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {col.label} ({grouped[col.status].length})
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3">
                {grouped[activeMobileTab].length === 0 ? (
                  <div className="rounded-2xl bg-surface border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                    {COLUMNS.find((c) => c.status === activeMobileTab)?.emptyHint}
                  </div>
                ) : (
                  grouped[activeMobileTab].map((item) => (
                    <TripCard
                      key={item.trip.id}
                      item={item}
                      status={activeMobileTab}
                      onOpen={() => navigate(`/trips/${item.trip.id}`)}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Desktop 3-column board (>= md) */}
            <div className="hidden md:grid md:grid-cols-3 gap-5 items-start">
              {COLUMNS.map((col) => (
                <section key={col.status} className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {col.label}
                    </h2>
                    <span className="font-money text-xs font-semibold px-2 py-0.5 rounded-full bg-subtle text-muted-foreground">
                      {grouped[col.status].length}
                    </span>
                  </div>
                  {grouped[col.status].length === 0 ? (
                    <div className="rounded-2xl bg-surface/60 border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                      {col.emptyHint}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {grouped[col.status].map((item) => (
                        <TripCard
                          key={item.trip.id}
                          item={item}
                          status={col.status}
                          onOpen={() => navigate(`/trips/${item.trip.id}`)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </main>

      <TripEditorSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={(saved) => navigate(`/trips/${saved.id}`)}
      />
    </div>
  );
}
