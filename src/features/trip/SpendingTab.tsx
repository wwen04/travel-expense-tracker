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
import type { TripPalette } from '@/lib/palettes';

interface SpendingTabProps {
  tripData: TripData;
  ledger: TripLedger;
  palette: TripPalette;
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

export function SpendingTab({ tripData, ledger, palette, onOpenSheet }: SpendingTabProps) {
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
    return dailyData.reduce((best, cur) => (cur.sgd > best.sgd ? cur : best), dailyData[0]);
  }, [dailyData, selectedBarDate]);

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

  const donutSegments = useMemo(() => {
    const radius = 72;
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
        popX: Math.cos(midAngle) * 5,
        popY: Math.sin(midAngle) * 5,
      };
    });
  }, [positiveSlices, positiveSum]);

  const hasSideColumn =
    bookings.flights.length > 0 || bookings.stays.length > 0 || ledger.byPlace.length > 0;

  return (
    <div className="space-y-4">
      {/* 2-Up Composition Split (On-the-ground | Bookings) */}
      <section className="meridian-card rounded-[22px] p-3.5 grid grid-cols-2 divide-x divide-border">
        <div className="px-2 text-center">
          <div className="text-xs font-medium text-muted-foreground">On-the-ground</div>
          <div className="font-amount text-sm font-extrabold mt-0.5">
            {formatSGD(ledger.spending.groundSGD)}
          </div>
        </div>
        <div className="px-2 text-center">
          <div className="text-xs font-medium text-muted-foreground">Bookings</div>
          <div className="font-amount text-sm font-extrabold mt-0.5">
            {formatSGD(ledger.spending.bookingsSGD)}
          </div>
        </div>
      </section>

      <div className={hasSideColumn ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start' : ''}>
        {/* On-the-ground Analytics Card */}
        <section
          className={`meridian-card rounded-[24px] p-4 space-y-4 ${hasSideColumn ? 'lg:col-span-7' : ''}`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">On-the-ground</h2>
            {dailyData.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-xl bg-subtle shrink-0">
                <button
                  type="button"
                  onClick={() => setChartView('donut')}
                  aria-label="Category donut view"
                  className={`p-1.5 rounded-lg transition-[color,background-color] cursor-pointer ${
                    chartView === 'donut'
                      ? 'text-white shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  style={chartView === 'donut' ? { backgroundColor: palette.accent } : undefined}
                >
                  <PieChartIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setChartView('bars')}
                  aria-label="Daily spend bars view"
                  className={`p-1.5 rounded-lg transition-[color,background-color] cursor-pointer ${
                    chartView === 'bars'
                      ? 'text-white shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  style={chartView === 'bars' ? { backgroundColor: palette.accent } : undefined}
                >
                  <BarChart3 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {groundBreakdown.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No on-the-ground expenses yet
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
                          strokeWidth={isActive ? 22 : 16}
                          strokeLinecap={positiveSlices.length > 1 ? 'round' : 'butt'}
                          strokeDasharray={`${seg.segLen} ${seg.circumference - seg.segLen}`}
                          strokeDashoffset={seg.dashOffset}
                          transform={`translate(${isActive ? seg.popX.toFixed(1) : 0} ${isActive ? seg.popY.toFixed(1) : 0}) rotate(-90 100 100)`}
                          opacity={isActive ? 1 : 0.78}
                          onClick={() => setSelectedSliceId(seg.slice.id)}
                          className="cursor-pointer transition-[stroke-width,opacity] duration-200"
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                    <span className="text-xs font-medium text-muted-foreground">
                      {activeSlice.shortLabel}
                    </span>
                    <SplitSGD sgd={activeSlice.sgd} className="text-xl mt-0.5" />
                    <span
                      className="text-xs font-bold mt-0.5 font-amount"
                      style={{ color: activeSlice.color }}
                    >
                      {positiveSum.gt(0)
                        ? activeSlice.sgd.div(positiveSum).times(100).toFixed(0)
                        : '0'}
                      % share
                    </span>
                  </div>
                </div>
              )}

              {chartView === 'bars' && dailyData.length > 0 && activeBar && (
                <div className="pb-1">
                  <div
                    className={`flex items-end justify-between gap-1.5 h-44 pt-8 px-1 overflow-x-auto no-scrollbar ${
                      dailyData.length > 6 ? 'mask-fade-x pr-6' : ''
                    }`}
                  >
                    {dailyData.map((d, idx) => {
                      const pct = Math.max(12, Math.round((Math.max(0, d.sgd) / maxDailyVal) * 100));
                      const isSel = d.date === activeBar.date;
                      const isFirst = idx === 0;
                      const isLast = idx === dailyData.length - 1;
                      const pillAlign = isFirst
                        ? 'left-0'
                        : isLast
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2';
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onClick={() => setSelectedBarDate(d.date)}
                          className="flex-1 min-w-[34px] flex flex-col items-center gap-1.5 h-full justify-end relative cursor-pointer"
                        >
                          {isSel && (
                            <div
                              className={`absolute -top-7 ${pillAlign} px-2 py-0.5 rounded-lg text-white text-xs font-bold whitespace-nowrap shadow-sm font-amount z-10`}
                              style={{ backgroundColor: palette.accent }}
                            >
                              {formatSGD(d.bigSgd, { showCode: false })}
                            </div>
                          )}
                          <div className="w-full max-w-[34px] h-full rounded-xl bg-subtle flex items-end p-0.5 overflow-hidden">
                            <m.div
                              initial={{ scaleY: 0 }}
                              animate={{ scaleY: 1 }}
                              transition={{
                                duration: 0.34,
                                delay: staggerDelay(idx),
                                ease: EASE_OUT_EXPO,
                              }}
                              style={{
                                height: `${pct}%`,
                                transformOrigin: 'bottom',
                                backgroundColor: isSel
                                  ? palette.accent
                                  : 'rgba(148, 163, 184, 0.30)',
                              }}
                              className="w-full rounded-lg transition-colors"
                            />
                          </div>
                          <span
                            className={`text-xs font-bold ${
                              isSel ? 'text-foreground' : 'text-muted-foreground'
                            }`}
                          >
                            {d.shortDay}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Breakdown: Selected Day ONLY in Bars view; Full Trip in Donut view */}
              {chartView === 'bars' && activeBar ? (
                <div className="space-y-2 pt-2 border-t border-border">
                  <div className="flex items-center justify-between px-1 text-xs">
                    <span className="font-bold">{activeBar.label} breakdown</span>
                    <span className="font-amount font-extrabold">
                      {formatSGD(activeBar.bigSgd)}
                    </span>
                  </div>
                  {dayBreakdown.length === 0 ? (
                    <div className="py-3 text-center text-xs text-muted-foreground">
                      No expenses on {activeBar.label}
                    </div>
                  ) : (
                    dayBreakdown.map((row, idx) => {
                      const pctNum =
                        dayPositiveSum.gt(0) && row.sgd.gt(0)
                          ? Number(row.sgd.div(dayPositiveSum).times(100).toFixed(1))
                          : 0;

                      return (
                        <div
                          key={`${activeBar.date}-${row.id}`}
                          className="p-2.5 rounded-2xl bg-subtle/50"
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CategoryBadge kind={row.id} size="sm" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{row.label}</div>
                                <div className="text-xs text-muted-foreground">
                                  {row.sgd.gt(0)
                                    ? `${Math.round(pctNum)}% of ${activeBar.label}`
                                    : 'Refund'}
                                </div>
                              </div>
                            </div>
                            <div className="font-amount text-xs font-bold shrink-0">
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
                                  duration: 0.34,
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
                <div className="space-y-1.5 pt-1">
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
                          if (row.value > 0) setSelectedSliceId(row.id);
                        }}
                        className={`w-full text-left p-2.5 rounded-2xl transition-[transform,background-color] active:scale-[0.99] cursor-pointer ${
                          isSelected ? 'bg-subtle' : 'hover:bg-subtle/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CategoryBadge kind={row.id} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{row.label}</div>
                              <div className="text-xs text-muted-foreground">
                                {row.sgd.gt(0) ? `${Math.round(pctNum)}% of ground` : 'Refund'}
                              </div>
                            </div>
                          </div>
                          <div className="font-amount text-xs font-bold shrink-0">
                            {formatSGD(row.sgd)}
                          </div>
                        </div>
                        {row.sgd.gt(0) && (
                          <div className="mt-2 h-1.5 rounded-full bg-subtle overflow-hidden">
                            <m.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: Math.max(0.03, pctNum / 100) }}
                              transition={{
                                duration: 0.38,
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
        </section>

        {/* Secondary Column on Desktop: Bookings & By Place */}
        {hasSideColumn && (
          <div className="space-y-4 lg:col-span-5">
            {(bookings.flights.length > 0 || bookings.stays.length > 0) && (
              <section className="meridian-card rounded-[24px] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">Bookings</h2>
                  <span className="font-amount text-xs font-bold">
                    {formatSGD(ledger.spending.bookingsSGD)}
                  </span>
                </div>

                <div className="divide-y divide-border text-xs">
                  {bookings.flights.map(({ expense: e, sgd, perPax, leadDays }) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                      className="w-full text-left py-2.5 hover:opacity-85 active:scale-[0.99] transition-[transform,opacity] flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryBadge kind="flights" size="sm" />
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            {e.flight
                              ? `${e.flight.origin} → ${e.flight.destination} · ${e.flight.pax} pax`
                              : e.description}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {e.flight
                              ? leadDays !== null && leadDays >= 0
                                ? `Booked ${leadDays}d ahead`
                                : formatShortDate(e.flight.departDate)
                              : formatShortDate(e.date)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-amount shrink-0">
                        <div className="font-bold">
                          {perPax ? `${formatSGD(perPax)}/pax` : formatSGD(sgd)}
                        </div>
                        {perPax && (
                          <div className="text-xs text-muted-foreground">{formatSGD(sgd)}</div>
                        )}
                      </div>
                    </button>
                  ))}

                  {bookings.stays.map(({ expense: e, sgd, perNight }) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                      className="w-full text-left py-2.5 hover:opacity-85 active:scale-[0.99] transition-[transform,opacity] flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryBadge kind="accommodation" size="sm" />
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            {e.stay
                              ? `${e.stay.city} · ${e.stay.nights} night${e.stay.nights > 1 ? 's' : ''}`
                              : e.description}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {e.stay ? e.description : formatShortDate(e.date)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-amount shrink-0">
                        <div className="font-bold">
                          {perNight ? `${formatSGD(perNight)}/night` : formatSGD(sgd)}
                        </div>
                        {perNight && (
                          <div className="text-xs text-muted-foreground">{formatSGD(sgd)}</div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {ledger.byPlace.length > 0 && (
              <section className="meridian-card rounded-[24px] p-4 space-y-2.5">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 shrink-0" style={{ color: palette.accent }} />
                  By place
                </h2>
                <div className="space-y-2">
                  {ledger.byPlace.map((row, idx) => {
                    const frac = row.sgd.gt(0)
                      ? Math.min(1, Math.max(0.06, Number(row.sgd.div(maxPlaceSgd).toString())))
                      : 0;
                    return (
                      <div
                        key={row.place}
                        className="relative rounded-2xl bg-subtle overflow-hidden px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <m.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: frac }}
                          transition={{
                            duration: 0.4,
                            delay: staggerDelay(idx),
                            ease: EASE_OUT_EXPO,
                          }}
                          style={{ transformOrigin: 'left', backgroundColor: palette.accentSoft }}
                          className="absolute inset-y-0 left-0 w-full"
                        />
                        <span className="relative z-10 font-bold truncate">{row.place}</span>
                        <span className="relative z-10 font-amount font-bold shrink-0">
                          {formatSGD(row.sgd)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
