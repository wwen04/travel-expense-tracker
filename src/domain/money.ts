import Big from 'big.js';
import { getCurrencyInfo } from './currencies';
import type { CurrencyCode, DecimalString, Minor } from './types';

const digitsCache = new Map<string, number>();

export function minorDigits(currency: CurrencyCode): number {
  const code = currency.toUpperCase();
  const cached = digitsCache.get(code);
  if (cached !== undefined) {
    return cached;
  }

  const known = getCurrencyInfo(code);
  if (known) {
    digitsCache.set(code, known.minorDigits);
    return known.minorDigits;
  }

  try {
    const resolved = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
    }).resolvedOptions();
    const digits = resolved.maximumFractionDigits ?? 2;
    digitsCache.set(code, digits);
    return digits;
  } catch {
    digitsCache.set(code, 2);
    return 2;
  }
}

export function minorFactor(currency: CurrencyCode): Big {
  return new Big(10).pow(minorDigits(currency));
}

export function toMinor(major: number | string | Big, currency: CurrencyCode): Minor {
  const bigVal = major instanceof Big ? major : new Big(major);
  const scaled = bigVal.times(minorFactor(currency)).round(0, Big.roundHalfUp);
  return Number(scaled.toFixed(0));
}

export function fromMinor(minor: Minor, currency: CurrencyCode): Big {
  return new Big(minor).div(minorFactor(currency));
}

const AMOUNT_REGEX = /^([+-]?)(\d+(?:\.\d+)?|\.\d+)([km]?)$/i;

/**
 * Parses human-friendly currency inputs into integer minor units.
 * Supports commas/spaces and shorthand suffixes:
 *   "55k" -> 55000 (VND), "1.2m" -> 1200000 (VND), "12.50" -> 1250 (SGD), "-50k" -> -50000
 */
export function parseAmountInput(raw: string, currency: CurrencyCode): Minor | null {
  const cleaned = raw.trim().replace(/[,\s_]/g, '');
  if (!cleaned) {
    return null;
  }

  const match = AMOUNT_REGEX.exec(cleaned);
  if (!match) {
    return null;
  }

  const [, sign, numPart, suffix] = match;
  let value: Big;
  try {
    value = new Big(numPart);
  } catch {
    return null;
  }

  const lowerSuffix = suffix.toLowerCase();
  if (lowerSuffix === 'k') {
    value = value.times(1_000);
  } else if (lowerSuffix === 'm') {
    value = value.times(1_000_000);
  }

  if (sign === '-') {
    value = value.times(-1);
  }

  const minor = toMinor(value, currency);
  if (!Number.isSafeInteger(minor)) {
    return null;
  }
  return minor === 0 ? 0 : minor;
}

export function parsePositiveDecimal(raw: DecimalString | undefined): Big | null {
  if (raw === undefined) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const val = new Big(trimmed);
    return val.gt(0) ? val : null;
  } catch {
    return null;
  }
}

export interface FormatMoneyOptions {
  showCode?: boolean;
  signed?: boolean;
  compact?: boolean;
}

function formatNumberWithCommas(fixedStr: string): string {
  const isNeg = fixedStr.startsWith('-');
  const unsigned = isNeg ? fixedStr.slice(1) : fixedStr;
  const [intPart, decPart] = unsigned.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const joined = decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
  return isNeg ? `-${joined}` : joined;
}

export function formatMoney(
  minor: Minor,
  currency: CurrencyCode,
  opts: FormatMoneyOptions = {},
): string {
  const { showCode = true, signed = false, compact = false } = opts;
  const code = currency.toUpperCase();
  const digits = minorDigits(code);
  const major = fromMinor(minor, code);
  const absMajor = major.abs();

  let numStr: string;
  if (compact && absMajor.gte(1_000_000)) {
    numStr = `${absMajor.div(1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  } else if (compact && absMajor.gte(10_000) && digits === 0) {
    numStr = `${absMajor.div(1_000).toFixed(1).replace(/\.0$/, '')}k`;
  } else {
    numStr = formatNumberWithCommas(absMajor.toFixed(digits));
  }

  const prefix = major.lt(0) ? '-' : signed && major.gt(0) ? '+' : '';
  return showCode ? `${prefix}${code} ${numStr}` : `${prefix}${numStr}`;
}

export function formatSGD(
  sgd: Big,
  opts: { showCode?: boolean; signed?: boolean } = {},
): string {
  const { showCode = true, signed = false } = opts;
  const rounded = sgd.round(2, Big.roundHalfUp);
  const absStr = formatNumberWithCommas(rounded.abs().toFixed(2));
  const prefix = rounded.lt(0) ? '-' : signed && rounded.gt(0) ? '+' : '';
  return showCode ? `${prefix}SGD ${absStr}` : `${prefix}${absStr}`;
}
