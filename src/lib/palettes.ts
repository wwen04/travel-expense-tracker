import type { Trip, Wallet } from '@/domain';

export interface TripPalette {
  id: string;
  name: string;
  accent: string;
  accentSoft: string;
  spine: string;
  badgeBg: string;
  wash: string;
  heroBg: string;
  pastBg: string;
}

export const TRIP_PALETTES: readonly TripPalette[] = [
  {
    id: 'sunset',
    name: 'Saigon Sunset',
    accent: '#F97316',
    accentSoft: 'rgba(249, 115, 22, 0.16)',
    spine: 'linear-gradient(180deg, #F97316 0%, #E11D48 100%)',
    badgeBg: 'linear-gradient(135deg, #EA580C 0%, #E11D48 100%)',
    wash: 'rgba(249, 115, 22, 0.16)',
    heroBg:
      'radial-gradient(circle at 86% 18%, rgba(251, 191, 36, 0.40), transparent 52%), linear-gradient(135deg, #C2410C 0%, #E11D48 56%, #9D174D 100%)',
    pastBg:
      'radial-gradient(circle at 86% 18%, rgba(251, 191, 36, 0.24), transparent 52%), linear-gradient(135deg, #9A3412 0%, #BE123C 56%, #831843 100%)',
  },
  {
    id: 'jade',
    name: 'Canton Jade',
    accent: '#10B981',
    accentSoft: 'rgba(16, 185, 129, 0.16)',
    spine: 'linear-gradient(180deg, #10B981 0%, #2563EB 100%)',
    badgeBg: 'linear-gradient(135deg, #047857 0%, #1D4ED8 100%)',
    wash: 'rgba(16, 185, 129, 0.16)',
    heroBg:
      'radial-gradient(circle at 86% 16%, rgba(52, 211, 153, 0.38), transparent 52%), linear-gradient(135deg, #047857 0%, #0D9488 52%, #1D4ED8 100%)',
    pastBg:
      'radial-gradient(circle at 86% 16%, rgba(52, 211, 153, 0.22), transparent 52%), linear-gradient(135deg, #065F46 0%, #0F766E 52%, #1E40AF 100%)',
  },
  {
    id: 'plum',
    name: 'Kyoto Plum',
    accent: '#EC4899',
    accentSoft: 'rgba(236, 72, 153, 0.16)',
    spine: 'linear-gradient(180deg, #F43F5E 0%, #7C3AED 100%)',
    badgeBg: 'linear-gradient(135deg, #BE123C 0%, #7C3AED 100%)',
    wash: 'rgba(236, 72, 153, 0.15)',
    heroBg:
      'radial-gradient(circle at 84% 18%, rgba(251, 113, 133, 0.40), transparent 52%), linear-gradient(135deg, #BE123C 0%, #9333EA 56%, #4C1D95 100%)',
    pastBg:
      'radial-gradient(circle at 84% 18%, rgba(251, 113, 133, 0.24), transparent 52%), linear-gradient(135deg, #9F1239 0%, #7E22CE 56%, #3B0764 100%)',
  },
  {
    id: 'cobalt',
    name: 'Alpine Cobalt',
    accent: '#0EA5E9',
    accentSoft: 'rgba(14, 165, 233, 0.16)',
    spine: 'linear-gradient(180deg, #38BDF8 0%, #2563EB 100%)',
    badgeBg: 'linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%)',
    wash: 'rgba(14, 165, 233, 0.16)',
    heroBg:
      'radial-gradient(circle at 86% 18%, rgba(56, 189, 248, 0.42), transparent 52%), linear-gradient(135deg, #0369A1 0%, #1D4ED8 58%, #1E3A8A 100%)',
    pastBg:
      'radial-gradient(circle at 86% 18%, rgba(56, 189, 248, 0.24), transparent 52%), linear-gradient(135deg, #075985 0%, #1E40AF 58%, #172554 100%)',
  },
  {
    id: 'lagoon',
    name: 'Saffron Lagoon',
    accent: '#F59E0B',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    spine: 'linear-gradient(180deg, #F59E0B 0%, #0D9488 100%)',
    badgeBg: 'linear-gradient(135deg, #D97706 0%, #0F766E 100%)',
    wash: 'rgba(245, 158, 11, 0.16)',
    heroBg:
      'radial-gradient(circle at 84% 18%, rgba(252, 211, 77, 0.38), transparent 52%), linear-gradient(135deg, #B45309 0%, #D97706 46%, #0F766E 100%)',
    pastBg:
      'radial-gradient(circle at 84% 18%, rgba(252, 211, 77, 0.22), transparent 52%), linear-gradient(135deg, #92400E 0%, #B45309 46%, #115E59 100%)',
  },
  {
    id: 'electric',
    name: 'Seoul Electric',
    accent: '#818CF8',
    accentSoft: 'rgba(129, 140, 248, 0.18)',
    spine: 'linear-gradient(180deg, #6366F1 0%, #EC4899 100%)',
    badgeBg: 'linear-gradient(135deg, #4338CA 0%, #DB2777 100%)',
    wash: 'rgba(99, 102, 241, 0.16)',
    heroBg:
      'radial-gradient(circle at 86% 18%, rgba(129, 140, 248, 0.44), transparent 52%), linear-gradient(135deg, #3730A3 0%, #6D28D9 52%, #DB2777 100%)',
    pastBg:
      'radial-gradient(circle at 86% 18%, rgba(129, 140, 248, 0.26), transparent 52%), linear-gradient(135deg, #312E81 0%, #5B21B6 52%, #9D174D 100%)',
  },
] as const;

export const TRIP_PALETTE_MAP: Record<string, TripPalette> = Object.fromEntries(
  TRIP_PALETTES.map((p) => [p.id, p]),
);

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getTripPalette(trip: Pick<Trip, 'id' | 'name' | 'themeId'>): TripPalette {
  if (trip.themeId && TRIP_PALETTE_MAP[trip.themeId]) {
    return TRIP_PALETTE_MAP[trip.themeId];
  }
  const seed = trip.name.trim().toLowerCase() || trip.id;
  const idx = hashString(seed) % TRIP_PALETTES.length;
  return TRIP_PALETTES[idx];
}

export interface WalletFinish {
  id: string;
  name: string;
  edgeColor: string;
  bg: string;
}

const CASH_FINISHES: readonly WalletFinish[] = [
  {
    id: 'terracotta',
    name: 'Terracotta Banknote',
    edgeColor: '#EA580C',
    bg: 'radial-gradient(circle at 86% 14%, rgba(251, 191, 36, 0.34), transparent 54%), linear-gradient(135deg, #9A3412 0%, #C2410C 48%, #7C2D12 100%)',
  },
  {
    id: 'emerald-note',
    name: 'Emerald Note',
    edgeColor: '#10B981',
    bg: 'radial-gradient(circle at 84% 16%, rgba(163, 230, 53, 0.28), transparent 52%), linear-gradient(135deg, #064E3B 0%, #059669 52%, #0D9488 100%)',
  },
  {
    id: 'saffron-gold',
    name: 'Saffron Note',
    edgeColor: '#D97706',
    bg: 'radial-gradient(circle at 86% 14%, rgba(253, 224, 71, 0.30), transparent 52%), linear-gradient(135deg, #78350F 0%, #B45309 50%, #92400E 100%)',
  },
];

const APP_FINISHES: readonly WalletFinish[] = [
  {
    id: 'cobalt-metal',
    name: 'Cobalt Metal',
    edgeColor: '#6366F1',
    bg: 'radial-gradient(circle at 88% 12%, rgba(236, 72, 153, 0.34), transparent 52%), linear-gradient(135deg, #1E1B4B 0%, #4338CA 52%, #0284C7 100%)',
  },
  {
    id: 'teal-prism',
    name: 'Emerald Prism',
    edgeColor: '#0D9488',
    bg: 'radial-gradient(circle at 84% 16%, rgba(56, 189, 248, 0.30), transparent 52%), linear-gradient(135deg, #064E3B 0%, #0D9488 52%, #0369A1 100%)',
  },
  {
    id: 'berry-metal',
    name: 'Amethyst Metal',
    edgeColor: '#DB2777',
    bg: 'radial-gradient(circle at 86% 14%, rgba(192, 132, 252, 0.34), transparent 52%), linear-gradient(135deg, #4C1D95 0%, #7E22CE 52%, #BE185D 100%)',
  },
];

export function getWalletFinish(
  wallet: Pick<Wallet, 'id' | 'kind' | 'name'>,
  index: number,
): WalletFinish {
  const pool = wallet.kind === 'cash' ? CASH_FINISHES : APP_FINISHES;
  return pool[Math.abs(index) % pool.length];
}
