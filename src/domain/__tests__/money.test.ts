import Big from 'big.js';
import { describe, expect, it } from 'vitest';
import {
  formatMoney,
  formatSGD,
  fromMinor,
  minorDigits,
  parseAmountInput,
  parsePositiveDecimal,
  toMinor,
} from '../money';

describe('money utilities', () => {
  it('returns correct minor digits for 0-decimal and 2-decimal currencies', () => {
    expect(minorDigits('SGD')).toBe(2);
    expect(minorDigits('MYR')).toBe(2);
    expect(minorDigits('CNY')).toBe(2);
    expect(minorDigits('VND')).toBe(0);
    expect(minorDigits('JPY')).toBe(0);
    expect(minorDigits('KRW')).toBe(0);
    expect(minorDigits('IDR')).toBe(0);
  });

  it('converts cleanly between major and integer minor units', () => {
    expect(toMinor('12.34', 'SGD')).toBe(1234);
    expect(toMinor(89.4, 'MYR')).toBe(8940);
    expect(toMinor('55000', 'VND')).toBe(55000);
    expect(fromMinor(1234, 'SGD').toFixed(2)).toBe('12.34');
    expect(fromMinor(55000, 'VND').toFixed(0)).toBe('55000');
  });

  it('parses shorthand k/m inputs, commas, and negative refunds', () => {
    expect(parseAmountInput('55k', 'VND')).toBe(55_000);
    expect(parseAmountInput('3.4M', 'VND')).toBe(3_400_000);
    expect(parseAmountInput('1.2m', 'VND')).toBe(1_200_000);
    expect(parseAmountInput('1,000,000', 'VND')).toBe(1_000_000);
    expect(parseAmountInput('-50k', 'VND')).toBe(-50_000);
    expect(parseAmountInput('89.40', 'MYR')).toBe(8940);
    expect(parseAmountInput('1.5k', 'MYR')).toBe(150_000);
    expect(parseAmountInput('-12.5', 'SGD')).toBe(-1250);
    expect(parseAmountInput('.5', 'SGD')).toBe(50);
  });

  it('rejects malformed amount inputs', () => {
    expect(parseAmountInput('', 'SGD')).toBeNull();
    expect(parseAmountInput('   ', 'VND')).toBeNull();
    expect(parseAmountInput('abc', 'SGD')).toBeNull();
    expect(parseAmountInput('12kk', 'VND')).toBeNull();
    expect(parseAmountInput('--50', 'SGD')).toBeNull();
  });

  it('parses positive decimals safely', () => {
    expect(parsePositiveDecimal('3.30')?.toFixed(2)).toBe('3.30');
    expect(parsePositiveDecimal('0')).toBeNull();
    expect(parsePositiveDecimal('-3.3')).toBeNull();
    expect(parsePositiveDecimal('nope')).toBeNull();
    expect(parsePositiveDecimal(undefined)).toBeNull();
  });

  it('formats money and SGD values consistently', () => {
    expect(formatMoney(1234, 'SGD')).toBe('SGD 12.34');
    expect(formatMoney(55000, 'VND')).toBe('VND 55,000');
    expect(formatMoney(3_400_000, 'VND', { compact: true })).toBe('VND 3.4M');
    expect(formatMoney(55_000, 'VND', { compact: true })).toBe('VND 55k');
    expect(formatMoney(-5000, 'SGD')).toBe('-SGD 50.00');
    expect(formatSGD(new Big('895.005'))).toBe('SGD 895.01');
    expect(formatSGD(new Big('-5'), { signed: true })).toBe('-SGD 5.00');
    expect(formatSGD(new Big('5'), { signed: true })).toBe('+SGD 5.00');
  });
});
