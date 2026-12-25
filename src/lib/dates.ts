import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { ISODate } from '@/domain';

export function todayISO(): ISODate {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(iso?: ISODate): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'MMM d');
  } catch {
    return iso;
  }
}

export function formatMediumDate(iso?: ISODate): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'EEE, MMM d, yyyy');
  } catch {
    return iso;
  }
}

export function formatDateRange(start?: ISODate, end?: ISODate): string {
  if (!start && !end) return 'Dates TBD';
  if (start && !end) return `From ${formatShortDate(start)}`;
  if (!start && end) return `Until ${formatShortDate(end)}`;
  try {
    const s = parseISO(start!);
    const e = parseISO(end!);
    if (s.getFullYear() === e.getFullYear()) {
      return `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`;
    }
    return `${format(s, 'MMM d, yyyy')} – ${format(e, 'MMM d, yyyy')}`;
  } catch {
    return `${start} – ${end}`;
  }
}

export function formatCompactDateRange(start?: ISODate, end?: ISODate): string {
  if (!start && !end) return 'Dates TBD';
  if (start && !end) return `From ${formatShortDate(start)}`;
  if (!start && end) return `Until ${formatShortDate(end)}`;
  try {
    const s = parseISO(start!);
    const e = parseISO(end!);
    if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
      return `${format(s, 'MMM d')} – ${format(e, 'd')}`;
    }
    return `${format(s, 'MMM d')} – ${format(e, 'MMM d')}`;
  } catch {
    return `${start} – ${end}`;
  }
}

export function getOngoingProgress(
  startDate?: ISODate,
  endDate?: ISODate,
  today: ISODate = todayISO(),
): { dayNumber: number; totalDays: number; pct: number } | null {
  if (!startDate || !endDate) return null;
  try {
    const start = parseISO(startDate);
    const end = parseISO(endDate);
    const now = parseISO(today);
    const totalDays = differenceInCalendarDays(end, start) + 1;
    if (totalDays < 1) return null;
    const rawDay = differenceInCalendarDays(now, start) + 1;
    const dayNumber = Math.min(totalDays, Math.max(1, rawDay));
    const pct = Math.round((dayNumber / totalDays) * 100);
    return { dayNumber, totalDays, pct };
  } catch {
    return null;
  }
}

export function getPlannedCountdown(
  startDate?: ISODate,
  today: ISODate = todayISO(),
): string | null {
  if (!startDate) return null;
  try {
    const days = differenceInCalendarDays(parseISO(startDate), parseISO(today));
    if (days <= 0) return null;
    if (days === 1) return 'Tomorrow';
    if (days < 90) return `In ${days}d`;
    const months = Math.round(days / 30);
    return `In ${months} mo`;
  } catch {
    return null;
  }
}
