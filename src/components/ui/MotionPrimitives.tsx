import { AnimatePresence, m } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

// eslint-disable-next-line react-refresh/only-export-components
export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

// eslint-disable-next-line react-refresh/only-export-components
export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.9,
};

export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

// eslint-disable-next-line react-refresh/only-export-components
export function staggerDelay(index: number): number {
  return Math.min(index, 6) * 0.028;
}

interface AccordionProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

export function Accordion({ open, children, className }: AccordionProps) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <m.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}

interface SlidingSegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  badge?: ReactNode;
}

interface SlidingSegmentedProps<T extends string> {
  layoutId: string;
  options: SlidingSegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  fit?: 'equal' | 'auto';
  className?: string;
  pillClassName?: string;
  pillStyle?: CSSProperties;
  buttonClassName?: string;
  activeTextClassName?: string;
}

export function SlidingSegmented<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  fit = 'equal',
  className,
  pillClassName,
  pillStyle,
  buttonClassName,
  activeTextClassName,
}: SlidingSegmentedProps<T>) {
  const isAuto = fit === 'auto';
  return (
    <div
      className={cn(
        isAuto ? 'flex items-center gap-0.5 p-1 rounded-[18px] bg-subtle' : 'grid gap-1 p-1 rounded-[18px] bg-subtle',
        className,
      )}
      style={
        isAuto
          ? undefined
          : { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
      }
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative py-2 px-2 rounded-[14px] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap',
              isAuto && 'flex-auto',
              isActive
                ? activeTextClassName ?? 'text-foreground'
                : 'text-muted-foreground hover:text-foreground',
              buttonClassName,
            )}
          >
            {isActive && (
              <m.span
                layoutId={layoutId}
                transition={SPRING_PILL}
                className={cn(
                  'absolute inset-0 rounded-[14px] bg-surface shadow-sm',
                  pillClassName,
                )}
                style={pillStyle}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.label}
              {opt.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}
