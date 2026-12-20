import type { CategoryId, ComputedBucket } from './types';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  emoji: string;
  color: string;
  defaultExcludeFromTripCost: boolean;
}

export const CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'flights',
    label: 'Flights',
    shortLabel: 'Flights',
    emoji: '✈️',
    color: '#2563EB',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'accommodation',
    label: 'Accommodation',
    shortLabel: 'Stay',
    emoji: '🏨',
    color: '#7C3AED',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'food',
    label: 'Food & Drinks',
    shortLabel: 'Food',
    emoji: '🍜',
    color: '#EA580C',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'transport',
    label: 'Local Transport',
    shortLabel: 'Transport',
    emoji: '🚕',
    color: '#0284C7',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'activities',
    label: 'Activities',
    shortLabel: 'Activities',
    emoji: '🎟️',
    color: '#0F766E',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'shopping',
    label: 'Shopping',
    shortLabel: 'Shopping',
    emoji: '🛍️',
    color: '#DB2777',
    defaultExcludeFromTripCost: true,
  },
  {
    id: 'gifts',
    label: 'Gifts',
    shortLabel: 'Gifts',
    emoji: '🎁',
    color: '#9333EA',
    defaultExcludeFromTripCost: true,
  },
  {
    id: 'connectivity',
    label: 'SIM / eSIM',
    shortLabel: 'SIM',
    emoji: '📶',
    color: '#65A30D',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'fees',
    label: 'Visa / Insurance / Fees',
    shortLabel: 'Fees',
    emoji: '🛂',
    color: '#64748B',
    defaultExcludeFromTripCost: false,
  },
  {
    id: 'misc',
    label: 'Misc',
    shortLabel: 'Misc',
    emoji: '📦',
    color: '#78716C',
    defaultExcludeFromTripCost: false,
  },
] as const;

export const CATEGORY_IDS: readonly CategoryId[] = CATEGORIES.map((c) => c.id);

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, CategoryMeta>;

export interface ComputedBucketMeta {
  id: ComputedBucket;
  label: string;
  emoji: string;
  color: string;
}

export const COMPUTED_BUCKETS: Record<ComputedBucket, ComputedBucketMeta> = {
  unlogged: {
    id: 'unlogged',
    label: 'Unlogged Cash',
    emoji: '👻',
    color: '#D97706',
  },
  leftover: {
    id: 'leftover',
    label: 'Leftover Cash',
    emoji: '💵',
    color: '#F59E0B',
  },
  unsettledGroup: {
    id: 'unsettledGroup',
    label: 'Unsettled Group Balance',
    emoji: '🤝',
    color: '#16A34A',
  },
  settlementAdjustment: {
    id: 'settlementAdjustment',
    label: 'Settlement FX Adjustment',
    emoji: '⚖️',
    color: '#94A3B8',
  },
};
