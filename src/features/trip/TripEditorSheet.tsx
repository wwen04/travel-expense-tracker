import { Plus, Trash2, X } from 'lucide-react';
import { m } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Accordion, SPRING_PILL } from '@/components/ui/MotionPrimitives';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { deleteTrip, saveTrip, useDefaultMyrRate } from '@/db';
import {
  COMMON_CURRENCIES,
  parsePositiveDecimal,
  type CurrencyCode,
  type DecimalString,
  type Trip,
} from '@/domain';
import { getTripPalette, TRIP_PALETTE_MAP, TRIP_PALETTES } from '@/lib/palettes';

const EMOJI_CHOICES = [
  '✈️',
  '🇻🇳',
  '🇨🇳',
  '🇯🇵',
  '🇹🇭',
  '🇰🇷',
  '🇹🇼',
  '🇮🇩',
  '🇲🇾',
  '🏔️',
  '🏖️',
  '🥟',
  '🍜',
  '🌍',
];

interface TripEditorSheetProps {
  open: boolean;
  onClose: () => void;
  trip?: Trip;
  onSaved?: (saved: Trip) => void;
  onDeleted?: () => void;
}

export function TripEditorSheet({
  open,
  onClose,
  trip,
  onSaved,
  onDeleted,
}: TripEditorSheetProps) {
  const defaultMyrRate = useDefaultMyrRate();
  const { showToast } = useToast();

  const [emoji, setEmoji] = useState('✈️');
  const [themeId, setThemeId] = useState<string>('');
  const [name, setName] = useState('');
  const [places, setPlaces] = useState<string[]>([]);
  const [placeDraft, setPlaceDraft] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [unitSize, setUnitSize] = useState(2);
  const [isGroupTrip, setIsGroupTrip] = useState(false);
  const [defaultGroupSize, setDefaultGroupSize] = useState(4);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('VND');
  const [rates, setRates] = useState<{ code: string; value: string }[]>([]);
  const [newRateCode, setNewRateCode] = useState('JPY');
  const [notes, setNotes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (trip) {
      setEmoji(trip.emoji ?? '✈️');
      setThemeId(trip.themeId ?? getTripPalette(trip).id);
      setName(trip.name);
      setPlaces(trip.places ?? []);
      setPlaceDraft('');
      setStartDate(trip.startDate ?? '');
      setEndDate(trip.endDate ?? '');
      setUnitSize(trip.unitSize);
      setIsGroupTrip(trip.isGroupTrip);
      setDefaultGroupSize(
        trip.defaultGroupSize
          ? Math.max(trip.unitSize + 1, trip.defaultGroupSize)
          : Math.max(trip.unitSize + 1, 4),
      );
      const initialCurrency = (trip.defaultCurrency ?? 'SGD').toUpperCase();
      setDefaultCurrency(initialCurrency);
      const initialRates = Object.entries(trip.rates).map(([code, value]) => ({
        code: code.toUpperCase(),
        value,
      }));
      if (
        initialCurrency !== 'SGD' &&
        !initialRates.some((r) => r.code === initialCurrency)
      ) {
        initialRates.unshift({ code: initialCurrency, value: '' });
      }
      setRates(initialRates);
      setNotes(trip.notes ?? '');
    } else {
      setEmoji('✈️');
      setThemeId(TRIP_PALETTES[0].id);
      setName('');
      setPlaces([]);
      setPlaceDraft('');
      setStartDate('');
      setEndDate('');
      setUnitSize(2);
      setIsGroupTrip(false);
      setDefaultGroupSize(4);
      setDefaultCurrency('VND');
      setRates([
        { code: 'VND', value: '' },
        { code: 'MYR', value: defaultMyrRate },
      ]);
      setNotes('');
    }
    setConfirmDelete(false);
  }, [open, trip, defaultMyrRate]);

  function commitPlaceDraft() {
    const tokens = placeDraft
      .split(/[,→>]+|->/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setPlaces((prev) => [...prev, ...tokens]);
    setPlaceDraft('');
  }

  function removePlace(idx: number) {
    setPlaces((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleDefaultCurrencyChange(nextRaw: string) {
    const prevCode = defaultCurrency.toUpperCase();
    const nextCode = nextRaw.toUpperCase();
    setDefaultCurrency(nextCode);
    setRates((prev) => {
      // Drop the previous default currency row if it was left blank (except MYR)
      const cleaned = prev.filter(
        (r) => !(r.code === prevCode && r.code !== 'MYR' && r.value.trim() === ''),
      );
      if (nextCode !== 'SGD' && !cleaned.some((r) => r.code === nextCode)) {
        return [{ code: nextCode, value: '' }, ...cleaned];
      }
      return cleaned;
    });
  }

  function handleAddRateRow() {
    const code = newRateCode.toUpperCase();
    if (code === 'SGD' || rates.some((r) => r.code === code)) {
      return;
    }
    setRates((prev) => [...prev, { code, value: '' }]);
  }

  function updateRateRow(idx: number, value: string) {
    setRates((prev) => prev.map((r, i) => (i === idx ? { ...r, value } : r)));
  }

  function removeRateRow(idx: number) {
    setRates((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      showToast('Trip name is required', 'error');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showToast('End date cannot be earlier than start date', 'error');
      return;
    }

    const extraPlaces = placeDraft
      .split(/[,→>]+|->/)
      .map((s) => s.trim())
      .filter(Boolean);
    const finalPlaces = [...places, ...extraPlaces];

    const rateRecord: Record<CurrencyCode, DecimalString> = {};
    for (const row of rates) {
      const val = row.value.trim();
      if (!val) continue;
      if (!parsePositiveDecimal(val)) {
        showToast(`Invalid rate for ${row.code}`, 'error');
        return;
      }
      rateRecord[row.code.toUpperCase()] = val;
    }
    if (!rateRecord.MYR) {
      rateRecord.MYR = defaultMyrRate;
    }

    const saved = await saveTrip({
      id: trip?.id,
      createdAt: trip?.createdAt,
      name: trimmedName,
      emoji,
      themeId: themeId || undefined,
      places: finalPlaces.length > 0 ? finalPlaces : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      unitSize: Math.max(1, unitSize),
      isGroupTrip,
      defaultGroupSize: isGroupTrip
        ? Math.max(Math.max(1, unitSize) + 1, defaultGroupSize)
        : undefined,
      rates: rateRecord,
      defaultCurrency: defaultCurrency || undefined,
      notes: notes.trim() || undefined,
    });

    showToast(trip ? 'Trip updated' : 'Trip created', 'success');
    onSaved?.(saved);
    onClose();
  }

  async function handleDelete() {
    if (!trip) return;
    await deleteTrip(trip.id);
    setConfirmDelete(false);
    showToast('Trip deleted');
    onClose();
    onDeleted?.();
  }

  const activePalette = TRIP_PALETTE_MAP[themeId] ?? TRIP_PALETTES[0];
  const sheetThemeVars = {
    '--brand': activePalette.accent,
    '--brand-fg': '#ffffff',
    '--brand-soft': activePalette.accentSoft,
    '--trip-gradient': activePalette.badgeBg,
  } as CSSProperties;

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={trip ? 'Edit trip' : 'New trip'}
        panelStyle={sheetThemeVars}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Palette Color Swatches */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">Color</label>
            <div className="grid grid-cols-6 gap-2">
              {TRIP_PALETTES.map((p) => {
                const selected = themeId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setThemeId(p.id)}
                    aria-label={p.name}
                    title={p.name}
                    className={`h-9 rounded-xl cursor-pointer transition-[transform,opacity] active:scale-95 ${
                      selected
                        ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ background: p.badgeBg }}
                  />
                );
              })}
            </div>
          </div>

          {/* Emoji selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">Icon</label>
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center cursor-pointer transition-[transform,opacity] ${
                    emoji === em
                      ? 'bg-primary-soft ring-2 ring-primary scale-105'
                      : 'bg-subtle hover:opacity-80'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          {/* Trip Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">Trip name</label>
            <input
              type="text"
              required
              placeholder="Trip name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-2xl bg-subtle text-sm font-semibold outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Places / Route */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">Places</label>
            {places.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {places.map((p, idx) => (
                  <span
                    key={`${p}-${idx}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-primary-soft text-primary text-xs font-bold"
                  >
                    {idx > 0 && <span className="opacity-60">→</span>}
                    {p}
                      <button
                        type="button"
                        onClick={() => removePlace(idx)}
                        aria-label={`Remove ${p}`}
                        className="p-1 -mr-1 hover:opacity-70 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="City or route"
                value={placeDraft}
                onChange={(e) => setPlaceDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPlaceDraft();
                  }
                }}
                className="flex-1 h-10 px-3.5 rounded-2xl bg-subtle text-xs outline-none focus:ring-2 focus:ring-primary"
              />
              <Button variant="secondary" size="sm" onClick={commitPlaceDraft} className="h-10">
                Add
              </Button>
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Start date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-11 px-3 rounded-2xl bg-subtle text-xs font-money outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">End date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-11 px-3 rounded-2xl bg-subtle text-xs font-money outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          {/* Unit Size & Default Currency */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Unit size (pax)</label>
              <div className="h-11 px-2 rounded-2xl bg-subtle flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setUnitSize((n) => Math.max(1, n - 1))}
                  className="w-8 h-8 rounded-xl bg-surface text-sm font-bold cursor-pointer"
                >
                  −
                </button>
                <span className="font-money font-bold text-sm">{unitSize}</span>
                <button
                  type="button"
                  onClick={() =>
                    setUnitSize((n) => {
                      const next = Math.min(20, n + 1);
                      setDefaultGroupSize((g) => Math.max(g, next + 1));
                      return next;
                    })
                  }
                  className="w-8 h-8 rounded-xl bg-surface text-sm font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Default Currency</label>
              <Select
                value={defaultCurrency}
                onChange={(e) => handleDefaultCurrencyChange(e.target.value)}
                wrapperClassName="w-full"
                className="h-11 pl-3.5 rounded-2xl bg-subtle text-sm font-money font-bold focus:ring-2 focus:ring-primary"
              >
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Group trip animated switch + default group size */}
          <div className="rounded-2xl bg-subtle p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-bold">Group trip</div>
              <button
                type="button"
                role="switch"
                aria-checked={isGroupTrip}
                aria-label="Group trip"
                onClick={() => setIsGroupTrip((v) => !v)}
                className={`relative w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer flex items-center ${
                  isGroupTrip ? 'bg-primary justify-end' : 'bg-surface border border-border justify-start'
                }`}
              >
                <m.span
                  layout
                  transition={SPRING_PILL}
                  className={`w-5 h-5 rounded-full shadow-sm ${
                    isGroupTrip ? 'bg-primary-foreground' : 'bg-muted-foreground/50'
                  }`}
                />
              </button>
            </div>

            <Accordion open={isGroupTrip}>
              <div className="pt-2.5 border-t border-border flex items-center justify-between gap-3">
                <div className="text-xs font-bold">Default group size</div>
                <div className="h-9 px-1.5 rounded-xl bg-surface border border-border flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease default group size"
                    onClick={() =>
                      setDefaultGroupSize((g) => Math.max(unitSize + 1, g - 1))
                    }
                    className="w-7 h-7 rounded-lg bg-subtle text-xs font-bold cursor-pointer"
                  >
                    −
                  </button>
                  <span className="font-money font-bold text-xs w-5 text-center">
                    {Math.max(unitSize + 1, defaultGroupSize)}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase default group size"
                    onClick={() => setDefaultGroupSize((g) => Math.min(50, g + 1))}
                    className="w-7 h-7 rounded-lg bg-subtle text-xs font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </Accordion>
          </div>

          {/* Trip Exchange Rates */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted-foreground">
              Reference Rates (1 SGD = X)
            </label>
            <div className="space-y-2">
              {rates.map((r, idx) => (
                <div key={r.code} className="flex items-center gap-2">
                  <div className="flex-1 flex items-center rounded-2xl bg-subtle px-3.5 h-11 gap-2">
                    <span className="text-xs text-muted-foreground shrink-0">1 SGD =</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="rate"
                      value={r.value}
                      onChange={(e) => updateRateRow(idx, e.target.value)}
                      className="w-full h-full bg-transparent font-money text-sm font-bold outline-none"
                    />
                    <span className="text-xs font-money font-bold text-muted-foreground">
                      {r.code}
                    </span>
                  </div>
                  {r.code !== 'MYR' && (
                    <button
                      type="button"
                      onClick={() => removeRateRow(idx)}
                      aria-label={`Remove ${r.code} rate`}
                      className="p-2.5 rounded-xl text-muted-foreground hover:text-owe cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={newRateCode}
                onChange={(e) => setNewRateCode(e.target.value)}
                className="h-9 pl-3 rounded-xl bg-subtle text-xs font-money font-bold"
              >
                {COMMON_CURRENCIES.filter(
                  (c) => c.code !== 'SGD' && !rates.some((r) => r.code === c.code),
                ).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
              <Button variant="secondary" size="sm" onClick={handleAddRateRow}>
                <Plus className="w-3.5 h-3.5" />
                Add Rate
              </Button>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-muted-foreground">Notes</label>
            <textarea
              rows={2}
              placeholder="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-subtle text-xs outline-none focus:ring-2 focus:ring-primary resize-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            {trip && (
              <Button
                variant="danger"
                size="lg"
                aria-label="Delete trip"
                onClick={() => setConfirmDelete(true)}
                className="px-4"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
            <Button type="submit" size="lg" className="flex-1">
              {trip ? 'Save Trip' : 'Create Trip'}
            </Button>
          </div>
        </form>
      </BottomSheet>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete trip?"
        description={`Permanently delete "${trip?.name ?? ''}" and all of its wallets, expenses, balance checks, and settlements?`}
        confirmLabel="Delete Trip"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}
