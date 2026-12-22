import Big from 'big.js';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { BarChart3, MapPin, PieChart as PieChartIcon } from 'lucide-react';
import { m } from 'motion/react';
import { useMemo, useState } from 'react';
import { CategoryBadge } from '@/components/ui/CategoryBadge';
import { EASE_OUT_EXPO, staggerDelay } from '@/components/ui/MotionPrimitives';
import { SplitSGD } from '@/components/ui/SplitMoney';
import {
  CATEGORY_MAP,
  COMPUTED_BUCKETS,
  GROUND_CATEGORY_IDS,
  formatSGD,
  isBookingCategory,
  type Expense,
  type GroundCategoryId,
  type TripData,
  type TripLedger,
} from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { formatShortDate } from '@/lib/dates';

interface SpendingTabProps {
  tripData: TripData;
  ledger: TripLedger;
  onOpenSheet: (target: QuickAddTarget) => void;
}

interface GroundRow {
  id: GroundCategoryId | 'unlogged';
  label: string;
  shortLabel: string;
  color: string;
  sgd: Big;
  value: number;
}

export function SpendingTab({ tripData, ledger, onOpenSheet }: SpendingTabProps) {
  const { expenses } = tripData;
  const [chartView, setChartView] = useState<'donut' | 'bars'>('donut');
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [selectedBarDate, setSelectedBarDate] = useState<string | null>(null);

  const groundBreakdown = useMemo(() => {
    const rows: GroundRow[] = [];

    for (const catId of GROUND_CATEGORY_IDS) {
      const sgd = ledger.spending.groundByCategory[catId];
      if (!sgd.eq(0)) {
        const meta = CATEGORY_MAP[catId];
        rows.push({
          id: catId,
          label: meta.label,
          shortLabel: meta.shortLabel,
          color: meta.color,
          sgd,
          value: Number(sgd.toFixed(2)),
        });
      }
    }

    const unlogged = ledger.spending.groundByCategory.unlogged;
    if (unlogged.abs().gte('0.005')) {
      const meta = COMPUTED_BUCKETS.unlogged;
      rows.push({
        id: 'unlogged',
        label: meta.label,
        shortLabel: 'Unlogged',
        color: meta.color,
        sgd: unlogged,
        value: Number(unlogged.toFixed(2)),
      });
    }

    rows.sort((a, b) => b.sgd.cmp(a.sgd));
    return rows;
  }, [ledger.spending.groundByCategory]);

  const positiveSlices = useMemo(
    () => groundBreakdown.filter((r) => r.value > 0),
    [groundBreakdown],
  );

  const positiveSum = useMemo(
    () => positiveSlices.reduce((acc, r) => acc.plus(r.sgd), new Big(0)),
    [positiveSlices],
  );

  const activeSlice = useMemo(() => {
    if (positiveSlices.length === 0) return null;
    if (!selectedSliceId) return positiveSlices[0];
    return positiveSlices.find((s) => s.id === selectedSliceId) ?? positiveSlices[0];
  }, [positiveSlices, selectedSliceId]);

  const dailyData = useMemo(
    () =>
      ledger.spending.groundByDay.map((d) => ({
        date: d.date,
        label: formatShortDate(d.date),
        shortDay: d.date.slice(8),
        sgd: Number(d.sgd.toFixed(2)),
        bigSgd: d.sgd,
      })),
    [ledger.spending.groundByDay],
  );

  const maxDailyVal = useMemo(() => {
    if (dailyData.length === 0) return 1;
    return Math.max(1, ...dailyData.map((d) => Math.max(0, d.sgd)));
  }, [dailyData]);

  const activeBar = useMemo(() => {
    if (dailyData.length === 0) return null;
    if (selectedBarDate) {
      const match = dailyData.find((d) => d.date === selectedBarDate);
      if (match) return match;
    }
    // Default highlight to peak day
    return dailyData.reduce((best, cur) => (cur.sgd > best.sgd ? cur : best), dailyData[0]);
  }, [dailyData, selectedBarDate]);

  // Selected day's on-the-ground category breakdown (shown in Daily Bars view)
  const dayBreakdown = useMemo(() => {
    if (!activeBar) return [];
    const totals = new Map<GroundCategoryId, Big>();

    for (const e of expenses) {
      if (e.date !== activeBar.date || isBookingCategory(e.category)) continue;
      const catId = e.category as GroundCategoryId;
      const sgd = ledger.expenseValuations[e.id]?.shareSGD ?? new Big(0);
      totals.set(catId, (totals.get(catId) ?? new Big(0)).plus(sgd));
    }

    const rows: GroundRow[] = [];
    for (const [catId, sgd] of totals.entries()) {
      if (!sgd.eq(0)) {
        const meta = CATEGORY_MAP[catId];
        rows.push({
          id: catId,
          label: meta.label,
          shortLabel: meta.shortLabel,
          color: meta.color,
          sgd,
          value: Number(sgd.toFixed(2)),
        });
      }
    }

    rows.sort((a, b) => b.sgd.cmp(a.sgd));
    return rows;
  }, [activeBar, expenses, ledger.expenseValuations]);

  const dayPositiveSum = useMemo(
    () => dayBreakdown.filter((r) => r.value > 0).reduce((acc, r) => acc.plus(r.sgd), new Big(0)),
    [dayBreakdown],
  );

  // Bookings (Flights & Accommodation)
  const bookings = useMemo(() => {
    const flights: {
      expense: Expense;
      sgd: Big;
      perPax: Big | null;
      leadDays: number | null;
    }[] = [];
    const stays: {
      expense: Expense;
      sgd: Big;
      perNight: Big | null;
    }[] = [];

    for (const e of expenses) {
      const sgd = ledger.expenseValuations[e.id]?.shareSGD ?? new Big(0);
      if (e.category === 'flights') {
        let perPax: Big | null = null;
        let leadDays: number | null = null;
        if (e.flight) {
          perPax = sgd.div(Math.max(1, e.flight.pax));
          try {
            leadDays = differenceInCalendarDays(
              parseISO(e.flight.departDate),
              parseISO(e.date),
            );
          } catch {
            leadDays = null;
          }
        }
        flights.push({ expense: e, sgd, perPax, leadDays });
      } else if (e.category === 'accommodation') {
        const perNight = e.stay ? sgd.div(Math.max(1, e.stay.nights)) : null;
        stays.push({ expense: e, sgd, perNight });
      }
    }

    return { flights, stays };
  }, [expenses, ledger.expenseValuations]);

  const maxPlaceSgd = useMemo(() => {
    if (ledger.byPlace.length === 0) return new Big(1);
    const max = ledger.byPlace[0].sgd;
    return max.gt(0) ? max : new Big(1);
  }, [ledger.byPlace]);

  // Rounded-cap segmented SVG donut geometry
  const donutSegments = useMemo(() => {
    const radius = 74;
    const circumference = 2 * Math.PI * radius;
    const gap = positiveSlices.length > 1 ? 11 : 0;
    let offset = 0;

    return positiveSlices.map((slice) => {
      const fraction = positiveSum.gt(0) ? Number(slice.sgd.div(positiveSum).toString()) : 0;
      const pct = Math.round(fraction * 100);
      const rawLen = fraction * circumference;
      const segLen = positiveSlices.length === 1 ? circumference : Math.max(6, rawLen - gap);
      const midAngle = ((offset + segLen / 2) / circumference) * 2 * Math.PI - Math.PI / 2;
      const dashOffset = -offset;
      offset += rawLen;

      return {
        slice,
        pct,
        radius,
        circumference,
        segLen,
        dashOffset,
        popX: Math.cos(midAngle) * 5.5,
        popY: Math.sin(midAngle) * 5.5,
      };
    });
  }, [positiveSlices, positiveSum]);

  return (
    <div className="space-y-4">
      {/* 2-Up Composition Split (On-the-ground + Bookings) */}
      <m.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        className="meridian-card rounded-[24px] p-3.5 grid grid-cols-2 divide-x divide-border"
      >
        <div className="px-2 text-center">
          <div className="text-[11px] font-semibold text-muted-foreground">On-the-ground</div>
          <div className="font-amount text-sm font-extrabold mt-0.5">
            {formatSGD(ledger.spending.groundSGD)}
          </div>
        </div>
        <div className="px-2 text-center">
          <div className="text-[11px] font-semibold text-muted-foreground">Bookings</div>
          <div className="font-amount text-sm font-extrabold mt-0.5">
            {formatSGD(ledger.spending.bookingsSGD)}
          </div>
        </div>
      </m.section>

      {/* On-the-Ground Analytics Card (Interactive Donut / Daily Bars Toggle) */}
      <m.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: staggerDelay(1), ease: EASE_OUT_EXPO }}
        className="meridian-card rounded-[26px] p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              On-the-Ground
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Excludes flights, accommodation &amp; leftover cash
            </p>
          </div>
          {dailyData.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-subtle shrink-0">
              <button
                type="button"
                onClick={() => setChartView('donut')}
                aria-label="Category donut view"
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  chartView === 'donut'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <PieChartIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setChartView('bars')}
                aria-label="Daily spend bars view"
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  chartView === 'bars'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {groundBreakdown.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            No on-the-ground expenses logged yet.
          </div>
        ) : (
          <>
            {chartView === 'donut' && positiveSlices.length > 0 && activeSlice && (
              <div className="relative flex items-center justify-center py-2">
                <svg viewBox="0 0 200 200" className="w-48 h-48 overflow-visible">
                  {donutSegments.map((seg) => {
                    const isActive = seg.slice.id === activeSlice.id;
                    return (
                      <circle
                        key={seg.slice.id}
                        cx={100}
                        cy={100}
                        r={seg.radius}
                        fill="none"
                        stroke={seg.slice.color}
                        strokeWidth={isActive ? 22 : 17}
                        strokeLinecap={positiveSlices.length > 1 ? 'round' : 'butt'}
                        strokeDasharray={`${seg.segLen} ${seg.circumference - seg.segLen}`}
                        strokeDashoffset={seg.dashOffset}
                        transform={`translate(${isActive ? seg.popX.toFixed(1) : 0} ${isActive ? seg.popY.toFixed(1) : 0}) rotate(-90 100 100)`}
                        opacity={isActive ? 1 : 0.82}
                        onClick={() => setSelectedSliceId(seg.slice.id)}
                        className="cursor-pointer transition-all duration-200"
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    On-the-Ground
                  </span>
                  <SplitSGD sgd={ledger.spending.groundSGD} className="text-xl mt-0.5" />
                  <span
                    className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                    style={{ backgroundColor: activeSlice.color }}
                  >
                    {activeSlice.shortLabel} ·{' '}
                    {positiveSum.gt(0)
                      ? activeSlice.sgd.div(positiveSum).times(100).toFixed(0)
                      : '0'}
                    %
                  </span>
                </div>
              </div>
            )}

            {chartView === 'bars' && dailyData.length > 0 && activeBar && (
              <div className="pt-7 pb-1 space-y-2.5">
                <div className="flex items-end justify-between gap-1.5 h-36 px-1 overflow-x-auto no-scrollbar">
                  {dailyData.map((d, idx) => {
                    const pct = Math.max(12, Math.round((Math.max(0, d.sgd) / maxDailyVal) * 100));
                    const isSel = d.date === activeBar.date;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => setSelectedBarDate(d.date)}
                        className="flex-1 min-w-[34px] flex flex-col items-center gap-1.5 h-full justify-end relative cursor-pointer"
                      >
                        {isSel && (
                          <div className="absolute -top-7 px-2 py-1 rounded-xl meridian-spotlight text-[10px] font-bold whitespace-nowrap shadow-md font-amount">
                            {formatSGD(d.bigSgd, { showCode: false })}
                          </div>
                        )}
                        <div className="w-full max-w-[34px] h-full rounded-2xl bg-subtle flex items-end p-0.5 overflow-hidden">
                          <m.div
                            initial={{ scaleY: 0 }}
                            animate={{ scaleY: 1 }}
                            transition={{
                              duration: 0.38,
                              delay: staggerDelay(idx),
                              ease: EASE_OUT_EXPO,
                            }}
                            style={{
                              height: `${pct}%`,
                              transformOrigin: 'bottom',
                              backgroundColor: isSel ? 'var(--brand)' : 'rgba(100, 116, 139, 0.28)',
                            }}
                            className="w-full rounded-xl transition-colors"
                          />
                        </div>
                        <span
                          className={`text-[10px] font-bold ${
                            isSel ? 'text-foreground' : 'text-muted-foreground'
                          }`}
                        >
                          {d.shortDay}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-center text-[11px] text-muted-foreground font-medium">
                  Selected: <strong className="text-foreground">{activeBar.label}</strong> ·{' '}
                  <span className="font-amount font-bold text-foreground">
                    {formatSGD(activeBar.bigSgd)}
                  </span>
                </div>
              </div>
            )}

            {/* Category Progress Cards (Full-trip in Donut view; Selected Day in Bars view) */}
            {chartView === 'bars' && activeBar ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between px-1 pb-0.5 text-[11px]">
                  <span className="font-bold text-muted-foreground">
                    {activeBar.label} Breakdown
                  </span>
                  <span className="font-amount font-extrabold">
                    {formatSGD(activeBar.bigSgd)}
                  </span>
                </div>
                {dayBreakdown.length === 0 ? (
                  <div className="py-3 text-center text-xs text-muted-foreground">
                    No category expenses on {activeBar.label}.
                  </div>
                ) : (
                  dayBreakdown.map((row, idx) => {
                    const pctNum =
                      dayPositiveSum.gt(0) && row.sgd.gt(0)
                        ? Number(row.sgd.div(dayPositiveSum).times(100).toFixed(1))
                        : 0;

                    return (
                      <div key={`${activeBar.date}-${row.id}`} className="p-2.5 rounded-2xl bg-subtle/40">
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CategoryBadge kind={row.id} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{row.label}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {row.sgd.gt(0)
                                  ? `${Math.round(pctNum)}% of ${activeBar.label}`
                                  : 'Refund / credit'}
                              </div>
                            </div>
                          </div>
                          <div className="font-amount text-xs font-extrabold shrink-0">
                            {formatSGD(row.sgd)}
                          </div>
                        </div>
                        {row.sgd.gt(0) && (
                          <div className="mt-2 h-1.5 rounded-full bg-subtle overflow-hidden">
                            <m.div
                              key={`${activeBar.date}-${row.id}-bar`}
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: Math.max(0.03, pctNum / 100) }}
                              transition={{
                                duration: 0.36,
                                delay: staggerDelay(idx),
                                ease: EASE_OUT_EXPO,
                              }}
                              style={{ transformOrigin: 'left', backgroundColor: row.color }}
                              className="h-full rounded-full"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                {groundBreakdown.map((row, idx) => {
                  const pctNum =
                    positiveSum.gt(0) && row.sgd.gt(0)
                      ? Number(row.sgd.div(positiveSum).times(100).toFixed(1))
                      : 0;
                  const isSelected = activeSlice?.id === row.id;

                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        if (row.value > 0) {
                          setSelectedSliceId(row.id);
                        }
                      }}
                      className={`w-full text-left p-2.5 rounded-2xl transition-all active:scale-[0.99] cursor-pointer ${
                        isSelected ? 'bg-subtle' : 'hover:bg-subtle/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CategoryBadge kind={row.id} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold truncate">{row.label}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {row.sgd.gt(0) ? `${Math.round(pctNum)}% of ground spend` : 'Refund / credit'}
                            </div>
                          </div>
                        </div>
                        <div className="font-amount text-xs font-extrabold shrink-0">
                          {formatSGD(row.sgd)}
                        </div>
                      </div>
                      {row.sgd.gt(0) && (
                        <div className="mt-2 h-1.5 rounded-full bg-subtle overflow-hidden">
                          <m.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: Math.max(0.03, pctNum / 100) }}
                            transition={{
                              duration: 0.42,
                              delay: staggerDelay(idx),
                              ease: EASE_OUT_EXPO,
                            }}
                            style={{ transformOrigin: 'left', backgroundColor: row.color }}
                            className="h-full rounded-full"
                          />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </m.section>

      {/* Bookings (Flights & Accommodation) */}
      {(bookings.flights.length > 0 || bookings.stays.length > 0) && (
        <m.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: staggerDelay(2), ease: EASE_OUT_EXPO }}
          className="meridian-card rounded-[24px] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Bookings
            </h2>
            <span className="font-amount text-xs font-extrabold">
              {formatSGD(ledger.spending.bookingsSGD)}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            {bookings.flights.map(({ expense: e, sgd, perPax, leadDays }) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                className="w-full text-left p-3 rounded-2xl bg-subtle hover:opacity-90 active:scale-[0.985] transition-all flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CategoryBadge kind="flights" size="sm" />
                  <div className="min-w-0">
                    <div className="font-extrabold truncate">
                      {e.flight
                        ? `${e.flight.origin} → ${e.flight.destination} · ${e.flight.pax} pax`
                        : e.description}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {e.flight
                        ? leadDays !== null && leadDays >= 0
                          ? `Booked ${leadDays}d ahead (${Math.round(leadDays / 7)} wk)`
                          : `Depart ${formatShortDate(e.flight.departDate)}`
                        : formatShortDate(e.date)}
                    </div>
                  </div>
                </div>
                <div className="text-right font-amount shrink-0">
                  <div className="font-extrabold">
                    {perPax ? `${formatSGD(perPax)}/pax` : formatSGD(sgd)}
                  </div>
                  {perPax && (
                    <div className="text-[11px] text-muted-foreground">{formatSGD(sgd)} total</div>
                  )}
                </div>
              </button>
            ))}

            {bookings.stays.map(({ expense: e, sgd, perNight }) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                className="w-full text-left p-3 rounded-2xl bg-subtle hover:opacity-90 active:scale-[0.985] transition-all flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CategoryBadge kind="accommodation" size="sm" />
                  <div className="min-w-0">
                    <div className="font-extrabold truncate">
                      {e.stay
                        ? `${e.stay.city} · ${e.stay.nights} night${e.stay.nights > 1 ? 's' : ''}`
                        : e.description}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {e.stay
                        ? `${e.description} · ${e.stay.guests} guest${e.stay.guests > 1 ? 's' : ''}`
                        : formatShortDate(e.date)}
                    </div>
                  </div>
                </div>
                <div className="text-right font-amount shrink-0">
                  <div className="font-extrabold">
                    {perNight ? `${formatSGD(perNight)}/night` : formatSGD(sgd)}
                  </div>
                  {perNight && (
                    <div className="text-[11px] text-muted-foreground">{formatSGD(sgd)} total</div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </m.section>
      )}

      {/* Optional By Place Breakdown */}
      {ledger.byPlace.length > 0 && (
        <m.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: staggerDelay(3), ease: EASE_OUT_EXPO }}
          className="meridian-card rounded-[24px] p-4 space-y-2.5"
        >
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            By Place
          </h2>
          <div className="space-y-2">
            {ledger.byPlace.map((row, idx) => {
              const frac = row.sgd.gt(0)
                ? Math.min(1, Math.max(0.06, Number(row.sgd.div(maxPlaceSgd).toString())))
                : 0;
              return (
                <div
                  key={row.place}
                  className="relative rounded-2xl bg-subtle overflow-hidden px-3.5 py-3 flex items-center justify-between text-xs"
                >
                  <m.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: frac }}
                    transition={{
                      duration: 0.44,
                      delay: staggerDelay(idx),
                      ease: EASE_OUT_EXPO,
                    }}
                    style={{ transformOrigin: 'left' }}
                    className="absolute inset-y-0 left-0 w-full bg-primary-soft opacity-80"
                  />
                  <span className="relative z-10 font-extrabold truncate">{row.place}</span>
                  <span className="relative z-10 font-amount font-extrabold shrink-0">
                    {formatSGD(row.sgd)}
                  </span>
                </div>
              );
            })}
          </div>
        </m.section>
      )}
    </div>
  );
}
