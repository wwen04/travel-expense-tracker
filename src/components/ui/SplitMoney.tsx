import Big from 'big.js';
import { formatSGD } from '@/domain';
import { cn } from '@/lib/utils';

interface SplitSGDProps {
  sgd: Big;
  signed?: boolean;
  className?: string;
  currencyClassName?: string;
  decimalClassName?: string;
}

/**
 * Renders SGD values using Meridian's split-decimal geometric display style:
 * softer currency code + bold integer + muted fractional cents.
 */
export function SplitSGD({
  sgd,
  signed = false,
  className,
  currencyClassName,
  decimalClassName,
}: SplitSGDProps) {
  const formatted = formatSGD(sgd, { showCode: false, signed });
  const isNeg = formatted.startsWith('-');
  const isPos = formatted.startsWith('+');
  const sign = isNeg ? '−' : isPos ? '+' : '';
  const unsigned = isNeg || isPos ? formatted.slice(1) : formatted;
  const [whole, dec] = unsigned.split('.');

  return (
    <span className={cn('font-amount font-extrabold tracking-tight inline-flex items-baseline', className)}>
      {sign && <span className="mr-0.5">{sign}</span>}
      <span className={cn('text-[0.54em] font-semibold opacity-70 mr-1', currencyClassName)}>
        SGD
      </span>
      <span>{whole}</span>
      {dec !== undefined && (
        <span className={cn('text-[0.62em] font-semibold opacity-55', decimalClassName)}>
          .{dec}
        </span>
      )}
    </span>
  );
}
