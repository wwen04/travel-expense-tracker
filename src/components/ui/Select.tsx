import { ChevronDown } from 'lucide-react';
import { Children, isValidElement, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

function getSelectedOptionLabel(children: ReactNode, value: SelectProps['value']): ReactNode {
  const target = value === undefined || value === null ? '' : String(value);
  let firstLabel: ReactNode = '';
  let matchedLabel: ReactNode | null = null;

  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode }>(child)) return;
    const optVal = child.props.value !== undefined ? String(child.props.value) : '';
    if (firstLabel === '') {
      firstLabel = child.props.children ?? optVal;
    }
    if (optVal === target) {
      matchedLabel = child.props.children ?? optVal;
    }
  });

  return matchedLabel ?? firstLabel;
}

/**
 * Keeps the genuine native <select> (so Android/iOS open their native OS picker
 * without overflowing viewport height) as a transparent overlay above a cleanly
 * flex-centered visual shell, avoiding browser-specific <select> alignment and
 * native arrow quirks.
 */
export function Select({
  className,
  wrapperClassName,
  children,
  value,
  disabled,
  ...props
}: SelectProps) {
  const label = getSelectedOptionLabel(children, value);

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-between gap-1.5 pr-2.5 select-none focus-within:ring-2 focus-within:ring-primary',
        disabled && 'opacity-70',
        className,
        wrapperClassName,
      )}
    >
      <span className="truncate leading-none">{label}</span>
      <ChevronDown
        aria-hidden="true"
        className="w-3.5 h-3.5 text-muted-foreground shrink-0"
      />
      <select
        value={value}
        disabled={disabled}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
