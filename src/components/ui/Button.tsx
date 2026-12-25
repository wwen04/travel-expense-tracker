import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-trip-gradient hover:opacity-95 active:scale-[0.97] shadow-sm',
  secondary:
    'bg-subtle text-foreground hover:opacity-90 active:scale-[0.97]',
  soft:
    'bg-primary-soft text-primary hover:opacity-90 active:scale-[0.97]',
  ghost:
    'bg-transparent text-muted-foreground hover:bg-subtle hover:text-foreground active:scale-[0.97]',
  danger:
    'bg-owe-soft text-owe hover:opacity-90 active:scale-[0.97]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-xl',
  md: 'h-11 px-4 text-sm rounded-2xl',
  lg: 'h-12 px-5 text-sm rounded-2xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-bold transition-[transform,opacity,background-color,border-color] duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}
