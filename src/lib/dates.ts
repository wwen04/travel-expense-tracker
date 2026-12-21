import { format, parseISO } from 'date-fns';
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
