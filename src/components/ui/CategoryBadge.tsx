import {
  ArrowLeftRight,
  BedDouble,
  CarTaxiFront,
  Ghost,
  Gift,
  Handshake,
  Package,
  Plane,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Utensils,
  Wallet,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId, ComputedBucket } from '@/domain';
import { cn } from '@/lib/utils';

export type BadgeKind =
  | CategoryId
  | ComputedBucket
  | 'exchange'
  | 'convertBack'
  | 'check'
  | 'settlement';

interface BadgeSpec {
  Icon: LucideIcon;
  color: string;
  softBg: string;
}

const BADGE_SPECS: Record<BadgeKind, BadgeSpec> = {
  flights: { Icon: Plane, color: '#4F46E5', softBg: 'rgba(79, 70, 229, 0.12)' },
  accommodation: { Icon: BedDouble, color: '#7C3AED', softBg: 'rgba(124, 58, 237, 0.12)' },
  food: { Icon: Utensils, color: '#EA580C', softBg: 'rgba(234, 88, 12, 0.12)' },
  transport: { Icon: CarTaxiFront, color: '#0284C7', softBg: 'rgba(2, 132, 199, 0.12)' },
  activities: { Icon: Ticket, color: '#059669', softBg: 'rgba(5, 150, 105, 0.12)' },
  shopping: { Icon: ShoppingBag, color: '#DB2777', softBg: 'rgba(219, 39, 119, 0.12)' },
  gifts: { Icon: Gift, color: '#9333EA', softBg: 'rgba(147, 51, 234, 0.12)' },
  connectivity: { Icon: Wifi, color: '#65A30D', softBg: 'rgba(101, 163, 13, 0.12)' },
  fees: { Icon: ShieldCheck, color: '#475569', softBg: 'rgba(100, 116, 139, 0.14)' },
  misc: { Icon: Package, color: '#78716C', softBg: 'rgba(120, 113, 108, 0.14)' },
  unlogged: { Icon: Ghost, color: '#D97706', softBg: 'rgba(217, 119, 6, 0.14)' },
  leftover: { Icon: Scale, color: '#F59E0B', softBg: 'rgba(245, 158, 11, 0.14)' },
  openingCash: { Icon: Wallet, color: '#64748B', softBg: 'rgba(100, 116, 139, 0.14)' },
  unsettledGroup: { Icon: Handshake, color: '#059669', softBg: 'rgba(5, 150, 105, 0.14)' },
  settlementAdjustment: { Icon: Scale, color: '#64748B', softBg: 'rgba(100, 116, 139, 0.14)' },
  exchange: { Icon: ArrowLeftRight, color: '#0E6BA8', softBg: 'rgba(14, 107, 168, 0.14)' },
  convertBack: { Icon: ArrowLeftRight, color: '#059669', softBg: 'rgba(5, 150, 105, 0.14)' },
  check: { Icon: Scale, color: '#D97706', softBg: 'rgba(217, 119, 6, 0.14)' },
  settlement: { Icon: Handshake, color: '#059669', softBg: 'rgba(5, 150, 105, 0.14)' },
};

// eslint-disable-next-line react-refresh/only-export-components
export function getCategoryIcon(kind: BadgeKind): LucideIcon {
  return BADGE_SPECS[kind].Icon;
}

interface CategoryBadgeProps {
  kind: BadgeKind;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-8 h-8 rounded-xl', icon: 'w-4 h-4' },
  md: { box: 'w-10 h-10 rounded-2xl', icon: 'w-[18px] h-[18px]' },
  lg: { box: 'w-11 h-11 rounded-2xl', icon: 'w-5 h-5' },
};

export function CategoryBadge({ kind, size = 'md', className }: CategoryBadgeProps) {
  const spec = BADGE_SPECS[kind];
  const Icon = spec.Icon;
  const dims = SIZE_MAP[size];

  return (
    <span
      className={cn('inline-flex items-center justify-center shrink-0', dims.box, className)}
      style={{ backgroundColor: spec.softBg, color: spec.color }}
      aria-hidden="true"
    >
      <Icon className={dims.icon} />
    </span>
  );
}
