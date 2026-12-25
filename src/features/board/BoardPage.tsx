import { AlertTriangle, ArrowRight, MapPin, Plus, Settings } from 'lucide-react';
import { m } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { EASE_OUT_EXPO, SlidingSegmented, staggerDelay } from '@/components/ui/MotionPrimitives';
import { useBoardTrips, type BoardTripItem } from '@/db';
import {
  comparePastTrips,
  comparePlannedTrips,
  deriveTripStatus,
  formatSGD,
  type TripStatus,
} from '@/domain';
import { BackupReminder } from '@/features/backup/BackupReminder';
import { TripEditorSheet } from '@/features/trip/TripEditorSheet';
import {
  formatCompactDateRange,
  getOngoingProgress,
  getPlannedCountdown,
  todayISO,
} from '@/lib/dates';
import { getTripPalette } from '@/lib/palettes';

type BoardTab = 'planned' | 'past';

function formatBottomMeta(item: BoardTripItem): string {
  const { trip } = item;
  const dates = formatCompactDateRange(trip.startDate, trip.endDate);
  const unit = `${trip.unitSize} pax${trip.isGroupTrip ? ' · Group' : ''}`;
  return `${dates} · ${unit}`;
}

function getTripMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || 'TR';
}

function OngoingTripCard({
  item,
  today,
  index,
  onOpen,
}: {
  item: BoardTripItem;
  today: string;
  index: number;
  onOpen: () => void;
}) {
  const { trip, ledger } = item;
  const palette = getTripPalette(trip);
  const routeText = trip.places && trip.places.length > 0 ? trip.places.join(' → ') : null;
  const progress = getOngoingProgress(trip.startDate, trip.endDate, today);

  return (
    <m.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: staggerDelay(index), ease: EASE_OUT_EXPO }}
      whileTap={{ scale: 0.985 }}
      className="w-full text-left rounded-[24px] p-4 text-white relative overflow-hidden cursor-pointer shadow-xl"
      style={{ background: palette.heroBg }}
    >
      <div className="topo-pattern absolute inset-0 pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 space-y-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-lg font-extrabold tracking-tight leading-snug truncate">
              {trip.emoji ? `${trip.emoji} ` : ''}
              {trip.name}
            </div>
            {routeText && (
              <div className="text-xs text-white/80 font-medium mt-0.5 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{routeText}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ledger.estimated.count > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950">
                <AlertTriangle className="w-3 h-3" />
                {ledger.estimated.count} est.
              </span>
            )}
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
              style={{ background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(8px)' }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
              {progress ? `Day ${progress.dayNumber} of ${progress.totalDays}` : 'Ongoing'}
            </span>
          </div>
        </div>

        {progress && (
          <div className="h-1.5 w-full rounded-full bg-black/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-white/90"
              style={{ width: `${Math.max(8, progress.pct)}%` }}
            />
          </div>
        )}

        <div className="flex items-end justify-between gap-3 pt-0.5">
          <div className="text-xs text-white/80 font-medium truncate">
            {formatBottomMeta(item)}
          </div>
          <div className="text-right shrink-0 font-amount">
            <div className="text-[11px] text-white/75">Spent so far</div>
            <div className="text-base font-extrabold leading-tight">
              {formatSGD(ledger.spending.spentSoFarSGD)}
            </div>
          </div>
        </div>
      </div>
    </m.button>
  );
}

function PlannedTripCard({
  item,
  today,
  index,
  onOpen,
}: {
  item: BoardTripItem;
  today: string;
  index: number;
  onOpen: () => void;
}) {
  const { trip, ledger } = item;
  const palette = getTripPalette(trip);
  const routeText = trip.places && trip.places.length > 0 ? trip.places.join(' → ') : null;
  const countdown = getPlannedCountdown(trip.startDate, today);

  return (
    <m.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: staggerDelay(index), ease: EASE_OUT_EXPO }}
      whileTap={{ scale: 0.985 }}
      className="w-full text-left rounded-[22px] p-4 pl-5 meridian-card relative overflow-hidden cursor-pointer"
    >
      {/* Edge-to-edge chromatic left spine + full-bleed ambient corner wash */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1.5 pointer-events-none"
        style={{ background: palette.spine }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 96% 10%, ${palette.wash}, transparent 60%)`,
        }}
      />

      <div className="relative z-10 space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-2xl text-white text-sm font-extrabold flex items-center justify-center shrink-0 shadow-sm"
              style={{ background: palette.badgeBg }}
            >
              {trip.emoji ?? getTripMonogram(trip.name)}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight truncate">{trip.name}</div>
              {routeText && (
                <div className="text-xs text-muted-foreground font-medium flex items-center gap-1 truncate mt-0.5">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{routeText}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ledger.estimated.count > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-warn-soft text-warn">
                <AlertTriangle className="w-3 h-3" />
                {ledger.estimated.count} est.
              </span>
            )}
            {countdown && (
              <span className="text-xs font-semibold text-muted-foreground">{countdown}</span>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-border flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground font-medium truncate">
            {formatBottomMeta(item)}
          </span>
          <span className="font-amount font-extrabold shrink-0">
            {formatSGD(ledger.spending.spentSoFarSGD)}
          </span>
        </div>
      </div>
    </m.button>
  );
}

function PastTripCard({
  item,
  index,
  onOpen,
}: {
  item: BoardTripItem;
  index: number;
  onOpen: () => void;
}) {
  const { trip, ledger } = item;
  const palette = getTripPalette(trip);
  const routeText = trip.places && trip.places.length > 0 ? trip.places.join(' → ') : null;

  return (
    <m.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: staggerDelay(index), ease: EASE_OUT_EXPO }}
      whileTap={{ scale: 0.985 }}
      className="w-full text-left rounded-[22px] p-4 text-white relative overflow-hidden cursor-pointer shadow-lg"
      style={{ background: palette.pastBg }}
    >
      <div className="topo-pattern absolute inset-0 pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 space-y-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-base font-extrabold tracking-tight truncate">
              {trip.emoji ? `${trip.emoji} ` : ''}
              {trip.name}
            </div>
            {routeText && (
              <div className="text-xs text-white/80 font-medium mt-0.5 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{routeText}</span>
              </div>
            )}
          </div>

          {ledger.estimated.count > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950 shrink-0">
              <AlertTriangle className="w-3 h-3" />
              {ledger.estimated.count} est.
            </span>
          )}
        </div>

        <div className="pt-2.5 border-t border-white/20 flex items-center justify-between gap-2 text-xs">
          <span className="text-white/80 font-medium truncate">{formatBottomMeta(item)}</span>
          <span className="font-amount text-sm font-extrabold shrink-0">
            {formatSGD(ledger.totalSGD)}
          </span>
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
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: staggerDelay(index), ease: EASE_OUT_EXPO }}
      whileTap={{ scale: 0.985 }}
      className="w-full text-left rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer border-2 border-dotted transition-[transform,opacity,border-color]"
      style={{
        background: 'var(--new-card)',
        borderColor: 'var(--new-card-border)',
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm shrink-0">
          <Plus className="w-4 h-4" strokeWidth={2.5} />
        </span>
        <span className="text-sm font-extrabold tracking-tight">New trip</span>
      </div>
      <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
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

  const today = todayISO();

  const lanes = useMemo(() => {
    const ongoing: { item: BoardTripItem; status: TripStatus }[] = [];
    const upcoming: { item: BoardTripItem; status: TripStatus }[] = [];
    const past: { item: BoardTripItem; status: TripStatus }[] = [];

    for (const item of items) {
      const status = deriveTripStatus(item.trip, today);
      if (status === 'ongoing') ongoing.push({ item, status });
      else if (status === 'planned') upcoming.push({ item, status });
      else past.push({ item, status });
    }

    ongoing.sort((a, b) => comparePlannedTrips(a.item.trip, b.item.trip));
    upcoming.sort((a, b) => comparePlannedTrips(a.item.trip, b.item.trip));
    past.sort((a, b) => comparePastTrips(a.item.trip, b.item.trip));

    return {
      ongoing,
      upcoming,
      plannedTotal: ongoing.length + upcoming.length,
      past,
    };
  }, [items, today]);

  const activeTab: BoardTab =
    selectedTab ??
    (lanes.plannedTotal > 0 ? 'planned' : lanes.past.length > 0 ? 'past' : 'planned');

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight">Trips</h1>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Settings and Backup"
            className="w-10 h-10 rounded-2xl meridian-card flex items-center justify-center text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] cursor-pointer"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-1 pb-12 space-y-5">
        <BackupReminder />

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-44 rounded-[24px] meridian-card animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <m.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="meridian-card rounded-[28px] p-8 text-center space-y-4 max-w-md mx-auto mt-6"
          >
            <div className="w-14 h-14 rounded-[20px] bg-primary-soft text-primary flex items-center justify-center text-2xl mx-auto">
              ✈️
            </div>
            <h2 className="text-base font-extrabold tracking-tight">No trips yet</h2>
            <Button size="lg" onClick={() => setEditorOpen(true)} className="w-full">
              <Plus className="w-4 h-4" />
              New trip
            </Button>
          </m.section>
        ) : (
          <>
            <SlidingSegmented<BoardTab>
              layoutId="board-tabs"
              value={activeTab}
              onChange={setSelectedTab}
              options={[
                {
                  value: 'planned',
                  label: 'Planned',
                  badge: (
                    <span className="text-xs font-bold opacity-65 font-amount">
                      {lanes.plannedTotal}
                    </span>
                  ),
                },
                {
                  value: 'past',
                  label: 'Past',
                  badge: (
                    <span className="text-xs font-bold opacity-65 font-amount">
                      {lanes.past.length}
                    </span>
                  ),
                },
              ]}
            />

            {activeTab === 'planned' ? (
              <div className="space-y-5">
                {lanes.ongoing.length > 0 && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-xs font-bold text-muted-foreground">Ongoing</h2>
                      {lanes.ongoing.length > 1 && (
                        <span className="text-xs text-muted-foreground font-amount">
                          {lanes.ongoing.length} active
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {lanes.ongoing.map(({ item }, idx) => (
                        <OngoingTripCard
                          key={item.trip.id}
                          item={item}
                          today={today}
                          index={idx}
                          onOpen={() => navigate(`/trips/${item.trip.id}`)}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {lanes.upcoming.length > 0 && (
                  <section className="space-y-2.5">
                    {lanes.ongoing.length > 0 && (
                      <h2 className="text-xs font-bold text-muted-foreground px-1">Upcoming</h2>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {lanes.upcoming.map(({ item }, idx) => (
                        <PlannedTripCard
                          key={item.trip.id}
                          item={item}
                          today={today}
                          index={lanes.ongoing.length + idx}
                          onOpen={() => navigate(`/trips/${item.trip.id}`)}
                        />
                      ))}
                    </div>
                  </section>
                )}

                <NewTripCard
                  index={lanes.plannedTotal}
                  onClick={() => setEditorOpen(true)}
                />
              </div>
            ) : lanes.past.length === 0 ? (
              <div className="meridian-card rounded-[24px] p-8 text-center text-xs text-muted-foreground">
                No past trips yet
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {lanes.past.map(({ item }, idx) => (
                  <PastTripCard
                    key={item.trip.id}
                    item={item}
                    index={idx}
                    onOpen={() => navigate(`/trips/${item.trip.id}`)}
                  />
                ))}
              </div>
            )}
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
