import Big from 'big.js';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { AlertTriangle, MapPin } from 'lucide-react';
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CATEGORY_MAP,
  COMPUTED_BUCKETS,
  GROUND_CATEGORY_IDS,
  formatSGD,
  type Account,
  type Expense,
  type GroundCategoryId,
  type TripData,
  type TripLedger,
  type TripStatus,
} from '@/domain';
import type { QuickAddTarget } from '@/features/forms/QuickAddSheet';
import { formatShortDate } from '@/lib/dates';
import { WrapUpCard } from './WrapUpCard';

interface SummaryTabProps {
  tripData: TripData;
  accounts: Account[];
  ledger: TripLedger;
  tripStatus: TripStatus;
  onOpenWallets: () => void;
  onOpenSheet: (target: QuickAddTarget) => void;
  onEditTrip: () => void;
}

interface GroundRow {
  id: GroundCategoryId | 'unlogged';
  label: string;
  emoji: string;
  color: string;
  sgd: Big;
  value: number;
}

export function SummaryTab({
  tripData,
  accounts,
  ledger,
  tripStatus,
  onOpenWallets,
  onOpenSheet,
  onEditTrip,
}: SummaryTabProps) {
  const { trip, expenses, wallets } = tripData;
  const isDone = tripStatus === 'done';

  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const walletsById = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  // On-the-ground spending breakdown (excludes flights, accommodation, leftover, group buckets)
  const groundBreakdown = useMemo(() => {
    const rows: GroundRow[] = [];

    for (const catId of GROUND_CATEGORY_IDS) {
      const sgd = ledger.spending.groundByCategory[catId];
      if (!sgd.eq(0)) {
        const meta = CATEGORY_MAP[catId];
        rows.push({
          id: catId,
          label: meta.label,
          emoji: meta.emoji,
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
        emoji: meta.emoji,
        color: meta.color,
        sgd: unlogged,
        value: Number(unlogged.toFixed(2)),
      });
    }

    rows.sort((a, b) => b.sgd.cmp(a.sgd));
    return rows;
  }, [ledger.spending.groundByCategory]);

  const positivePieData = useMemo(
    () => groundBreakdown.filter((r) => r.value > 0),
    [groundBreakdown],
  );

  const positiveSum = useMemo(
    () => positivePieData.reduce((acc, r) => acc.plus(r.sgd), new Big(0)),
    [positivePieData],
  );

  // Daily on-the-ground spend bars (same basis: excludes flights & accommodation)
  const dailyData = useMemo(
    () =>
      ledger.spending.groundByDay.map((d) => ({
        date: d.date,
        label: formatShortDate(d.date),
        sgd: Number(d.sgd.toFixed(2)),
      })),
    [ledger.spending.groundByDay],
  );

  // Bookings list: all flights and accommodation expenses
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
              parseISO(e.flight.bookedOn),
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

  // "Also in the total" rows (only non-zero items that sit outside Bookings + Ground)
  const alsoInTotal = useMemo(() => {
    const rows: { id: string; label: string; sgd: Big; signed?: boolean }[] = [];
    if (isDone && ledger.spending.leftoverSGD.abs().gte('0.005')) {
      rows.push({
        id: 'leftover',
        label: 'Leftover cash kept',
        sgd: ledger.spending.leftoverSGD,
      });
    }
    if (!ledger.group.isSettled && ledger.group.unsettledSGD.abs().gte('0.005')) {
      rows.push({
        id: 'unsettled',
        label: 'Unsettled group balance',
        sgd: ledger.group.unsettledSGD,
        signed: true,
      });
    }
    if (ledger.group.isSettled && ledger.group.adjustmentSGD.abs().gte('0.005')) {
      rows.push({
        id: 'adjustment',
        label: 'Settlement FX difference',
        sgd: ledger.group.adjustmentSGD,
        signed: true,
      });
    }
    return rows;
  }, [isDone, ledger.spending.leftoverSGD, ledger.group]);

  const unitSize = Math.max(1, trip.unitSize || 1);
  const headlineTotal = isDone ? ledger.totalSGD : ledger.spending.spentSoFarSGD;
  const headlinePerPerson = headlineTotal.div(unitSize);

  const hasSources =
    ledger.sources.walletFunding.length > 0 ||
    ledger.sources.byAccount.length > 0 ||
    ledger.sources.settlements.receivedSgd.gt(0) ||
    ledger.sources.settlements.paidSgd.gt(0);

  return (
    <div className="space-y-4">
      {/* Warnings banner (missing rates, etc.) */}
      {ledger.warnings.length > 0 && (
        <div className="rounded-2xl bg-warn-soft text-warn border border-warn/25 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {ledger.warnings.length} calculation notice{ledger.warnings.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={onEditTrip}
              className="text-xs font-bold underline cursor-pointer"
            >
              Fix Rates
            </button>
          </div>
          <ul className="text-xs space-y-0.5 list-disc pl-4 opacity-90">
            {ledger.warnings.slice(0, 3).map((w, idx) => (
              <li key={`${w.code}-${idx}`}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 1. Headline KPI Hero Card */}
      <section className="rounded-2xl bg-surface border border-border p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs text-muted-foreground">
              {isDone ? 'Trip total' : 'Spent so far'}
            </div>
            <div className="font-money text-3xl font-bold tracking-tight mt-0.5">
              {formatSGD(headlineTotal)}
            </div>
          </div>
          {ledger.estimated.count > 0 && (
            <button
              type="button"
              onClick={onOpenWallets}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-warn-soft text-warn cursor-pointer shrink-0"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {ledger.estimated.count} est.
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border text-xs">
          <div>
            <div className="text-muted-foreground">Per person ({unitSize})</div>
            <div className="font-money font-bold text-sm mt-0.5">
              {formatSGD(headlinePerPerson)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">
              Ground / day{ledger.tripDays ? ` (${ledger.tripDays}d)` : ''}
            </div>
            <div className="font-money font-bold text-sm mt-0.5">
              {ledger.perDaySGD ? formatSGD(ledger.perDaySGD) : '—'}
            </div>
          </div>
          {!isDone && ledger.spending.leftoverSGD.gt(0) ? (
            <button
              type="button"
              onClick={onOpenWallets}
              className="text-left cursor-pointer"
            >
              <div className="text-muted-foreground">Cash on hand</div>
              <div className="font-money font-bold text-sm text-primary mt-0.5">
                {formatSGD(ledger.spending.leftoverSGD)}
              </div>
            </button>
          ) : (
            <div>
              <div className="text-muted-foreground">Bookings</div>
              <div className="font-money font-bold text-sm mt-0.5">
                {formatSGD(ledger.spending.bookingsSGD)}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Wrap-Up Checklist (Done trips only, until complete) */}
      {isDone && (
        <WrapUpCard tripData={tripData} ledger={ledger} onOpenSheet={onOpenSheet} />
      )}

      {/* 3. On-the-Ground Spending Chart + Daily Bars */}
      <section className="rounded-2xl bg-surface border border-border p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              On-the-Ground Spending
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Excludes flights, accommodation &amp; leftover cash
            </p>
          </div>
          <span className="font-money text-sm font-bold">
            {formatSGD(ledger.spending.groundSGD)}
          </span>
        </div>

        {groundBreakdown.length === 0 ? (
          <div className="py-5 text-center text-xs text-muted-foreground">
            No on-the-ground expenses logged yet.
          </div>
        ) : (
          <>
            {positivePieData.length > 0 && (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={positivePieData}
                      dataKey="value"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {positivePieData.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => [`SGD ${val.toFixed(2)}`, 'Amount']}
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: 'var(--ink)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="space-y-2.5">
              {groundBreakdown.map((row) => {
                const pct =
                  positiveSum.gt(0) && row.sgd.gt(0)
                    ? row.sgd.div(positiveSum).times(100).toFixed(0)
                    : null;
                return (
                  <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="truncate font-medium">
                        {row.emoji} {row.label}
                      </span>
                    </div>
                    <div className="font-money font-semibold shrink-0">
                      {formatSGD(row.sgd, { showCode: false })}
                      {pct !== null && (
                        <span className="text-muted-foreground font-normal ml-1.5">({pct}%)</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {dailyData.length > 0 && (
          <div className="pt-3 border-t border-border space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Daily Ground Spend (SGD)
            </div>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: number) => [`SGD ${val.toFixed(2)}`, 'Spent']}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: 'var(--ink)',
                    }}
                  />
                  <Bar dataKey="sgd" fill="var(--brand)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      {/* 4. Bookings (Flights & Accommodation) */}
      {(bookings.flights.length > 0 || bookings.stays.length > 0) && (
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Bookings
            </h2>
            <span className="font-money text-sm font-bold">
              {formatSGD(ledger.spending.bookingsSGD)}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            {bookings.flights.map(({ expense: e, sgd, perPax, leadDays }) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                className="w-full text-left p-3 rounded-xl bg-subtle hover:opacity-90 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    ✈️{' '}
                    {e.flight
                      ? `${e.flight.origin} → ${e.flight.destination} (${e.flight.pax} pax)`
                      : e.description}
                  </div>
                  <div className="text-muted-foreground truncate">
                    {e.flight
                      ? leadDays !== null && leadDays >= 0
                        ? `Booked ${leadDays}d ahead (${Math.round(leadDays / 7)} wk)`
                        : `Depart ${formatShortDate(e.flight.departDate)}`
                      : formatShortDate(e.date)}
                  </div>
                </div>
                <div className="text-right font-money shrink-0">
                  <div className="font-bold">
                    {perPax ? `${formatSGD(perPax)}/pax` : formatSGD(sgd)}
                  </div>
                  {perPax && <div className="text-muted-foreground">{formatSGD(sgd)} total</div>}
                </div>
              </button>
            ))}

            {bookings.stays.map(({ expense: e, sgd, perNight }) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onOpenSheet({ mode: 'edit-expense', expense: e })}
                className="w-full text-left p-3 rounded-xl bg-subtle hover:opacity-90 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    🏨{' '}
                    {e.stay
                      ? `${e.stay.city} · ${e.stay.nights} night${e.stay.nights > 1 ? 's' : ''}`
                      : e.description}
                  </div>
                  <div className="text-muted-foreground truncate">
                    {e.stay
                      ? `${e.description} (${e.stay.guests} guest${e.stay.guests > 1 ? 's' : ''})`
                      : formatShortDate(e.date)}
                  </div>
                </div>
                <div className="text-right font-money shrink-0">
                  <div className="font-bold">
                    {perNight ? `${formatSGD(perNight)}/night` : formatSGD(sgd)}
                  </div>
                  {perNight && <div className="text-muted-foreground">{formatSGD(sgd)} total</div>}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 5. Optional Per-Place Breakdown */}
      {ledger.byPlace.length > 0 && (
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            By Place (Tagged Expenses)
          </h2>
          <div className="space-y-2.5">
            {ledger.byPlace.map((row) => {
              const widthPct = row.sgd.gt(0)
                ? Math.min(100, Math.max(4, Number(row.sgd.div(maxPlaceSgd).times(100).toFixed(1))))
                : 0;
              return (
                <div key={row.place} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{row.place}</span>
                    <span className="font-money font-bold">{formatSGD(row.sgd)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Where the Money Came From (Net Money Out breakdown) */}
      <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Where the Money Came From
        </h2>

        {!hasSources ? (
          <div className="text-xs text-muted-foreground">No money movements logged yet.</div>
        ) : (
          <div className="space-y-2 text-xs">
            {ledger.sources.walletFunding.map((wf) => {
              const w = walletsById.get(wf.walletId);
              return (
                <div key={wf.walletId} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {w?.kind === 'cash' ? '💵' : '📱'} {w?.name ?? 'Wallet'} (net funding)
                  </span>
                  <span className="font-money font-semibold shrink-0">{formatSGD(wf.netSgd)}</span>
                </div>
              );
            })}

            {ledger.sources.byAccount.map((ac) => {
              const acct = accountsById.get(ac.accountId);
              return (
                <div key={ac.accountId} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    💳 {acct?.name ?? 'Account'} ({acct?.billingCurrency ?? 'SGD'})
                    {ac.estimatedSgd.gt(0) && (
                      <span className="ml-1 text-warn font-semibold">⚠ est.</span>
                    )}
                  </span>
                  <span className="font-money font-semibold shrink-0">{formatSGD(ac.sgd)}</span>
                </div>
              );
            })}

            {ledger.sources.settlements.receivedSgd.gt(0) && (
              <div className="flex items-center justify-between gap-2 text-owed">
                <span>🤝 Settlements Received</span>
                <span className="font-money font-semibold">
                  −{formatSGD(ledger.sources.settlements.receivedSgd)}
                </span>
              </div>
            )}

            {ledger.sources.settlements.paidSgd.gt(0) && (
              <div className="flex items-center justify-between gap-2 text-owe">
                <span>🤝 Settlements Paid</span>
                <span className="font-money font-semibold">
                  +{formatSGD(ledger.sources.settlements.paidSgd)}
                </span>
              </div>
            )}

            <div className="pt-2 border-t border-border flex items-center justify-between font-bold">
              <span>{isDone ? 'Trip total' : 'Total money out'}</span>
              <span className="font-money text-sm">{formatSGD(ledger.totalSGD)}</span>
            </div>

            {!isDone && ledger.spending.leftoverSGD.gt(0) && (
              <div className="text-[11px] text-muted-foreground">
                Includes {formatSGD(ledger.spending.leftoverSGD)} cash still on hand in wallets.
              </div>
            )}
          </div>
        )}
      </section>

      {/* 7. Also in the Total (only non-zero items outside Bookings + Ground) */}
      {alsoInTotal.length > 0 && (
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Also in the Total
          </h2>
          <div className="space-y-1.5 text-xs">
            {alsoInTotal.map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{row.label}</span>
                <span className="font-money font-semibold">
                  {formatSGD(row.sgd, { signed: row.signed })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
