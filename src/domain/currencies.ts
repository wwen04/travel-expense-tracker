import type { CurrencyCode } from './types';

export interface CurrencyInfo {
  code: CurrencyCode;
  name: string;
  symbol: string;
  minorDigits: number;
}

export const COMMON_CURRENCIES: readonly CurrencyInfo[] = [
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', minorDigits: 2 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', minorDigits: 2 },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', minorDigits: 0 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', minorDigits: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', minorDigits: 0 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', minorDigits: 2 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', minorDigits: 0 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', minorDigits: 0 },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', minorDigits: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', minorDigits: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', minorDigits: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', minorDigits: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', minorDigits: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', minorDigits: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', minorDigits: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', minorDigits: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', minorDigits: 2 },
] as const;

const CURRENCY_MAP = new Map<CurrencyCode, CurrencyInfo>(
  COMMON_CURRENCIES.map((c) => [c.code, c]),
);

export function getCurrencyInfo(code: CurrencyCode): CurrencyInfo | undefined {
  return CURRENCY_MAP.get(code.toUpperCase());
}
