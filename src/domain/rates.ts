import Big from 'big.js';
import { fromMinor, parsePositiveDecimal } from './money';
import type { CurrencyCode, DecimalString, Minor } from './types';

export interface ToSGDResult {
  sgd: Big;
  missingRate: boolean;
}

/**
 * Converts a minor-unit amount in `currency` to SGD using:
 *   1 SGD = rate units of `currency`  =>  SGD = major / rate
 * SGD always converts at rate = 1.
 */
export function toSGD(
  minor: Minor,
  currency: CurrencyCode,
  tripRates: Record<CurrencyCode, DecimalString>,
  rateOverride?: DecimalString,
): ToSGDResult {
  const code = currency.toUpperCase();
  const major = fromMinor(minor, code);

  if (code === 'SGD') {
    return { sgd: major, missingRate: false };
  }

  const rate =
    parsePositiveDecimal(rateOverride) ?? parsePositiveDecimal(tripRates[code]);

  if (!rate) {
    return { sgd: new Big(0), missingRate: true };
  }

  return { sgd: major.div(rate), missingRate: false };
}

/**
 * Returns SGD per 1 major unit of `currency` from an explicit rate override or trip.rates.
 * Returns null if no valid rate is present.
 */
export function getTripSgdPerUnit(
  currency: CurrencyCode,
  tripRates: Record<CurrencyCode, DecimalString>,
  rateOverride?: DecimalString,
): Big | null {
  const code = currency.toUpperCase();
  if (code === 'SGD') {
    return new Big(1);
  }
  const rate =
    parsePositiveDecimal(rateOverride) ?? parsePositiveDecimal(tripRates[code]);
  return rate ? new Big(1).div(rate) : null;
}
