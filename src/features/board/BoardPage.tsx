import { AlertTriangle, ArrowRight, MapPin, Plus, Settings } from 'lucide-react';
import { m } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { EASE_OUT_EXPO, SlidingSegmented, staggerDelay } from '@/components/ui/MotionPrimitives';
import { useBoardTrips, type BoardTripItem } from '@/db';
import { deriveTripStatus, formatSGD, type TripStatus } from '@/domain';
import { BackupReminder } from '@/features/backup/BackupReminder';
import { TripEditorSheet } from '@/features/trip/TripEditorSheet';
import { formatCompactDateRange, todayISO } from '@/lib/dates';

type BoardTab = 'planned' | 'past';

function TripPostcard({
  item,
  status,
  index,
  onOpen,
}: {
  item: BoardTripItem;
  status: TripStatus;
  index: number;
  onOpen: () => void;
}) {
  const { trip, ledger } = item;
  const isOngoing = status === 'ongoing';
  const isDone = status === 'done';
  const routeText = trip.places && trip.places.length > 0 ? trip.places.join(' → ') : null;
  const amount = isDone ? ledger.totalSGD : ledger.spending.spentSoFarSGD;
  const amountLabel = isDone ? 'Trip total' : 'Spent so far';

  const backdropStyle = isOngoing
    ? 'var(--postcard-ongoing)'
    : isDone
      ? 'var(--postcard-past)'
      : 'var(--postcard-planned)';

  return (
    <m.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: staggerDelay(index), ease: EASE_OUT_EXPO }}
      whileTap={{ scale: 0.98 }}
      className="w-full text-left rounded-[28px] p-3 pt-3.5 space-y-8 relative overflow-hidden cursor-pointer transition-shadow"
      style={{
        background: backdropStyle,
        border: isOngoing ? '1px solid rgba(56, 189, 248, 0.32)' : '1px solid var(--border)',
        boxShadow: isOngoing
          ? '0 18px 34px -14px rgba(13, 37, 63, 0.45)'
          : 'var(--shadow-card)',
      }}
    >
      {/* Floating Top Pills on Atmospheric Backdrop */}
      <div className="flex items-center justify-between gap-2 px-1">
        {routeText ? (
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold truncate max-w-[66%]"
            style={
              isOngoing
                ? {
                    background: 'rgba(255, 255, 255, 0.18)',
                    color: '#FFFFFF',
                    backdropFilter: 'blur(8px)',
                  }
                : {
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
                  }
            }
          >
            <MapPin className="w-3 h-3 shrink-0" />
            <span className="truncate">{routeText}</span>
          </span>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {ledger.estimated.count > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950">
              <AlertTriangle className="w-3 h-3" />
              {ledger.estimated.count} est.
            </span>
          )}
          {isOngoing ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-400 text-slate-950">
              Ongoing
            </span>
          ) : isDone ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-owed-soft text-owed">
              Done
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-planned-soft text-planned">
              Planned
            </span>
          )}
        </div>
      </div>

      {/* Elevated Inner Card */}
      <div className="rounded-[22px] bg-surface border border-border p-3.5 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-subtle flex items-center justify-center text-xl shrink-0">
              {trip.emoji ?? '✈️'}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight truncate">{trip.name}</div>
              <div className="text-[11px] text-muted-foreground font-medium truncate">
                {trip.unitSize} pax{trip.isGroupTrip ? ' · Group' : ''}
              </div>
            </div>
          </div>
          <span className="w-8 h-8 rounded-full bg-subtle text-muted-foreground flex items-center justify-center shrink-0">
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>

        {/* 3-Column Recessed Metadata Tray */}
        <div className="rounded-2xl bg-subtle px-3 py-2.5 grid grid-cols-[1.25fr_0.65fr_1.1fr] gap-2 text-center">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-muted-foreground">Dates</div>
            <div className="text-[11px] font-bold truncate mt-0.5">
              {formatCompactDateRange(trip.startDate, trip.endDate)}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-muted-foreground">Unit</div>
            <div className="text-[11px] font-bold truncate mt-0.5">{trip.unitSize} pax</div>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-muted-foreground">{amountLabel}</div>
            <div className="font-amount text-[11px] font-extrabold truncate mt-0.5">
              {formatSGD(amount)}
            </div>
          </div>
        </div>
      </div>
    </m.button>
  );
}

function NewTripCard({ index, onClick }: { index: number; onClick: () => void }) {
  return (
    <m.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: staggerDelay(index), ease: EASE_OUT_EXPO }}
      whileTap={{ scale: 0.98 }}
      className="w-full text-left rounded-[26px] p-4 flex items-center justify-between gap-3 cursor-pointer"
      style={{
        background: 'var(--new-card)',
        border: '1.5px dashed var(--brand)',
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-11 h-11 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shrink-0">
          <Plus className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-extrabold tracking-tight">New Trip</div>
          <div className="text-[11px] text-muted-foreground truncate">
            Start planning flights, stays &amp; wallets
          </div>
        </div>
      </div>
      <span className="px-3 py-1 rounded-full bg-surface border border-border text-[11px] font-bold text-primary shrink-0">
        Create
      </span>
    </m.button>
  );
}

export function BoardPage() {
  const navigate = useNavigate();
  const { loading, items } = useBoardTrips();
  const [selectedTab, setSelectedTab] = useState<BoardTab | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, []);

  const lanes = useMemo(() => {
    const today = todayISO();
    const ongoing: { item: BoardTripItem; status: TripStatus }[] = [];
    const planned: { item: BoardTripItem; status: TripStatus }[] = [];
    const past: { item: BoardTripItem; status: TripStatus }[] = [];

    for (const item of items) {
      const status = deriveTripStatus(item.trip, today);
      if (status === 'ongoing') ongoing.push({ item, status });
      else if (status === 'planned') planned.push({ item, status });
      else past.push({ item, status });
    }

    // Ongoing trips stand out pinned at the top of the Planned tab
    return {
      planned: [...ongoing, ...planned],
      past,
    };
  }, [items]);

  const activeTab: BoardTab =
    selectedTab ??
    (lanes.planned.length > 0 ? 'planned' : lanes.past.length > 0 ? 'past' : 'planned');

  const activeList = activeTab === 'planned' ? lanes.planned : lanes.past;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Clean Top Bar (Trips + Settings only — no bottom bar) */}
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Trips</h1>
            <p className="text-[11px] font-medium text-muted-foreground">
              SGD Reporting · Offline Ready
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Settings and Backup"
            className="w-10 h-10 rounded-2xl meridian-card flex items-center justify-center text-muted-foreground hover:text-foreground active:scale-95 transition-all cursor-pointer"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-2 pb-12 space-y-4">
        {/* Strictly static backup notice */}
        <BackupReminder />

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-52 rounded-[28px] meridian-card animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <m.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
            className="meridian-card rounded-[32px] p-8 text-center space-y-4 max-w-md mx-auto mt-6"
          >
            <div className="w-16 h-16 rounded-[22px] bg-primary-soft text-primary flex items-center justify-center text-3xl mx-auto">
              ✈️
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-extrabold tracking-tight">No trips yet</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Start a planned or ongoing trip to track wallets, exchanges, card taps, and
                Splitwise group shares in SGD.
              </p>
            </div>
            <Button size="lg" onClick={() => setEditorOpen(true)} className="w-full">
              <Plus className="w-4 h-4" />
              Create Your First Trip
            </Button>
          </m.section>
        ) : (
          <>
            {/* 2-Tab Sliding Switcher: Planned (Ongoing + Planned) | Past */}
            <SlidingSegmented<BoardTab>
              layoutId="board-tabs"
              value={activeTab}
              onChange={setSelectedTab}
              options={[
                {
                  value: 'planned',
                  label: 'Planned',
                  badge: (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        activeTab === 'planned'
                          ? 'bg-primary-soft text-primary'
                          : 'bg-surface text-muted-foreground'
                      }`}
                    >
                      {lanes.planned.length}
                    </span>
                  ),
                },
                {
                  value: 'past',
                  label: 'Past',
                  badge: (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        activeTab === 'past'
                          ? 'bg-primary-soft text-primary'
                          : 'bg-surface text-muted-foreground'
                      }`}
                    >
                      {lanes.past.length}
                    </span>
                  ),
                },
              ]}
            />

            {/* Postcard Deck */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {activeList.length === 0 && activeTab === 'past' ? (
                <div className="md:col-span-2 meridian-card rounded-[26px] border-dashed p-8 text-center text-xs text-muted-foreground">
                  Completed trips will appear here for reference.
                </div>
              ) : (
                activeList.map(({ item, status }, idx) => (
                  <TripPostcard
                    key={item.trip.id}
                    item={item}
                    status={status}
                    index={idx}
                    onOpen={() => navigate(`/trips/${item.trip.id}`)}
                  />
                ))
              )}

              {activeTab === 'planned' && (
                <div className={activeList.length % 2 === 0 ? 'md:col-span-2' : ''}>
                  <NewTripCard index={activeList.length} onClick={() => setEditorOpen(true)} />
                </div>
              )}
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
