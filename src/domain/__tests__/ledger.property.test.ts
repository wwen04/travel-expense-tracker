import Big from 'big.js';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeTripLedger } from '../ledger';
import type {
  Account,
  BalanceCheck,
  CategoryId,
  Expense,
  HomeCurrency,
  Settlement,
  Transfer,
  Trip,
  TripData,
  Wallet,
} from '../types';

const NOW = 1_700_000_000_000;
const EPS = 1e-9;

const CATEGORY_ARB = fc.constantFrom<CategoryId>(
  'flights',
  'accommodation',
  'transport',
  'food',
  'activities',
  'shopping',
  'gifts',
  'connectivity',
  'fees',
  'misc',
);

const FOREIGN_CUR_ARB = fc.constantFrom('VND', 'JPY', 'CNY', 'THB');
const HOME_CUR_ARB = fc.constantFrom<HomeCurrency>('SGD', 'MYR');
const DATE_ARB = fc.constantFrom(
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
  '2026-12-21',
  '2026-12-22',
);

const ACCOUNTS: Account[] = [
  { id: 'acct-sgd', name: 'DBS', kind: 'card', billingCurrency: 'SGD', createdAt: NOW, updatedAt: NOW },
  { id: 'acct-myr', name: 'Maybank', kind: 'card', billingCurrency: 'MYR', createdAt: NOW, updatedAt: NOW },
];

const tripDataArb: fc.Arbitrary<TripData> = fc
  .record({
    myrRate: fc.double({ min: 2.5, max: 4.0, noNaN: true }).map((n) => n.toFixed(4)),
    vndRate: fc.integer({ min: 15_000, max: 22_000 }).map(String),
    jpyRate: fc.integer({ min: 90, max: 130 }).map(String),
    cnyRate: fc.double({ min: 4.5, max: 6.0, noNaN: true }).map((n) => n.toFixed(3)),
    thbRate: fc.double({ min: 22, max: 30, noNaN: true }).map((n) => n.toFixed(3)),
    unitSize: fc.integer({ min: 1, max: 4 }),
    walletSpecs: fc.array(
      fc.record({
        currency: FOREIGN_CUR_ARB,
        kind: fc.constantFrom<'cash' | 'app'>('cash', 'app'),
        openingBalance: fc.integer({ min: 0, max: 500_000 }),
        funds: fc.array(
          fc.record({
            date: DATE_ARB,
            homeCurrency: HOME_CUR_ARB,
            homeAmount: fc.integer({ min: 100, max: 100_000 }),
            localAmount: fc.integer({ min: 1_000, max: 5_000_000 }),
          }),
          { minLength: 0, maxLength: 3 },
        ),
        convertBacks: fc.array(
          fc.record({
            date: DATE_ARB,
            homeCurrency: HOME_CUR_ARB,
            homeAmount: fc.integer({ min: 50, max: 20_000 }),
            localAmount: fc.integer({ min: 500, max: 500_000 }),
          }),
          { minLength: 0, maxLength: 2 },
        ),
        checks: fc.array(
          fc.record({
            date: DATE_ARB,
            counted: fc.integer({ min: 0, max: 3_000_000 }),
          }),
          { minLength: 0, maxLength: 2 },
        ),
      }),
      { minLength: 0, maxLength: 3 },
    ),
    expenseCount: fc.integer({ min: 0, max: 12 }),
    settlementSpecs: fc.array(
      fc.record({
        date: DATE_ARB,
        direction: fc.constantFrom<'received' | 'paid'>('received', 'paid'),
        currency: HOME_CUR_ARB,
        amount: fc.integer({ min: 100, max: 50_000 }),
        isLegacy: fc.boolean(),
        cleared: fc.array(
          fc.record({
            currency: fc.constantFrom('SGD', 'MYR', 'VND', 'JPY', 'CNY', 'THB'),
            sign: fc.constantFrom(-1, 1),
            magnitude: fc.integer({ min: 100, max: 1_000_000 }),
          }),
          { minLength: 0, maxLength: 3 },
        ),
      }),
      { minLength: 0, maxLength: 3 },
    ),
  })
  .chain((base) => {
    const trip: Trip = {
      id: 'prop-trip',
      name: 'Property Trip',
      startDate: '2026-12-18',
      endDate: '2026-12-22',
      unitSize: base.unitSize,
      isGroupTrip: true,
      rates: {
        MYR: base.myrRate,
        VND: base.vndRate,
        JPY: base.jpyRate,
        CNY: base.cnyRate,
        THB: base.thbRate,
      },
      createdAt: NOW,
      updatedAt: NOW,
    };

    const wallets: Wallet[] = [];
    const transfers: Transfer[] = [];
    const balanceChecks: BalanceCheck[] = [];

    base.walletSpecs.forEach((ws, wi) => {
      const wId = `w-${wi}`;
      wallets.push({
        id: wId,
        tripId: trip.id,
        name: `${ws.currency} ${ws.kind} ${wi}`,
        kind: ws.kind,
        currency: ws.currency,
        openingBalance: ws.openingBalance,
        createdAt: NOW + wi,
        updatedAt: NOW + wi,
      });

      ws.funds.forEach((f, fi) => {
        transfers.push({
          id: `tf-${wi}-${fi}`,
          tripId: trip.id,
          walletId: wId,
          date: f.date,
          type: 'fund',
          homeCurrency: f.homeCurrency,
          homeAmount: f.homeAmount,
          localAmount: f.localAmount,
          createdAt: NOW + fi,
          updatedAt: NOW + fi,
        });
      });

      ws.convertBacks.forEach((cb, ci) => {
        transfers.push({
          id: `cb-${wi}-${ci}`,
          tripId: trip.id,
          walletId: wId,
          date: cb.date,
          type: 'convertBack',
          homeCurrency: cb.homeCurrency,
          homeAmount: cb.homeAmount,
          localAmount: cb.localAmount,
          createdAt: NOW + 100 + ci,
          updatedAt: NOW + 100 + ci,
        });
      });

      ws.checks.forEach((ck, cki) => {
        balanceChecks.push({
          id: `bc-${wi}-${cki}`,
          tripId: trip.id,
          walletId: wId,
          date: ck.date,
          counted: ck.counted,
          createdAt: NOW + 200 + cki,
          updatedAt: NOW + 200 + cki,
        });
      });
    });

    const expenseArb: fc.Arbitrary<Expense> = fc.record({
      date: DATE_ARB,
      category: CATEGORY_ARB,
      mode: fc.constantFrom<'wallet' | 'account-home' | 'account-foreign-billed' | 'account-foreign-est' | 'friend'>(
        'wallet',
        'account-home',
        'account-foreign-billed',
        'account-foreign-est',
        'friend',
      ),
      walletIdx: fc.integer({ min: 0, max: Math.max(0, wallets.length - 1) }),
      accountId: fc.constantFrom('acct-sgd', 'acct-myr'),
      currency: FOREIGN_CUR_ARB,
      total: fc.integer({ min: 100, max: 1_000_000 }),
      shareRatio: fc.double({ min: 0.1, max: 1.0, noNaN: true }),
      isRefund: fc.boolean(),
      billedAmount: fc.integer({ min: 100, max: 50_000 }),
    }).map((spec) => {
      const sign = spec.isRefund ? -1 : 1;
      const total = sign * spec.total;
      const share = sign * Math.max(1, Math.round(spec.total * spec.shareRatio));
      const baseExp = {
        id: `exp-${spec.total}-${spec.mode}`,
        tripId: trip.id,
        date: spec.date,
        category: spec.category,
        description: `Item ${spec.mode}`,
        createdAt: NOW,
        updatedAt: NOW,
      };

      if (spec.mode === 'wallet' && wallets.length > 0) {
        const w = wallets[spec.walletIdx % wallets.length];
        return {
          ...baseExp,
          currency: w.currency,
          share,
          paidBy: 'me' as const,
          payment: { method: 'wallet' as const, walletId: w.id, total },
        };
      }

      if (spec.mode === 'friend') {
        return {
          ...baseExp,
          currency: spec.currency,
          share,
          paidBy: 'friend' as const,
        };
      }

      if (spec.mode === 'account-home') {
        const acct = ACCOUNTS.find((a) => a.id === spec.accountId)!;
        return {
          ...baseExp,
          currency: acct.billingCurrency,
          share,
          paidBy: 'me' as const,
          payment: { method: 'account' as const, accountId: acct.id, total },
        };
      }

      if (spec.mode === 'account-foreign-billed') {
        return {
          ...baseExp,
          currency: spec.currency,
          share,
          paidBy: 'me' as const,
          payment: {
            method: 'account' as const,
            accountId: spec.accountId,
            total,
            billedAmount: sign * spec.billedAmount,
          },
        };
      }

      return {
        ...baseExp,
        currency: spec.currency,
        share,
        paidBy: 'me' as const,
        payment: { method: 'account' as const, accountId: spec.accountId, total },
      };
    });

    const settlements: Settlement[] = base.settlementSpecs.map((s, si) => ({
      id: `st-${si}`,
      tripId: trip.id,
      date: s.date,
      direction: s.direction,
      amount: s.amount,
      currency: s.currency,
      ...(s.isLegacy
        ? {}
        : {
            cleared: s.cleared.map((c) => ({
              currency: c.currency,
              amount: c.sign * c.magnitude,
            })),
          }),
      createdAt: NOW + si,
      updatedAt: NOW + si,
    }));

    return fc
      .array(expenseArb, { minLength: base.expenseCount, maxLength: base.expenseCount })
      .map((expenses) => {
        // Ensure unique expense IDs
        const uniqueExpenses = expenses.map((e, i) => ({ ...e, id: `exp-${i}` }));
        return {
          trip,
          wallets,
          transfers,
          expenses: uniqueExpenses,
          settlements,
          balanceChecks,
        };
      });
  });

describe('computeTripLedger reconciliation invariants (property-based)', () => {
  it('always satisfies the two-ledger reconciliation identity across 1,000 random trips', () => {
    fc.assert(
      fc.property(tripDataArb, (tripData) => {
        const ledger = computeTripLedger(tripData, ACCOUNTS);

        // 1. Core identity:
        // Trip total === sum(shareSGD) + unlogged + leftover - opening + unsettled + fxDifferenceSGD
        const sumShares = Object.values(ledger.expenseValuations).reduce(
          (acc, v) => acc.plus(v.shareSGD),
          new Big(0),
        );
        const groupDelta = ledger.group.netValuedSGD.minus(ledger.group.settledSGD);
        const rhs = sumShares
          .plus(ledger.byCategory.unlogged)
          .plus(ledger.byCategory.leftover)
          .minus(ledger.spending.openingSGD)
          .plus(ledger.group.unsettledSGD)
          .plus(ledger.fxDifferenceSGD);

        expect(ledger.totalSGD.minus(rhs).abs().toNumber()).toBeLessThan(EPS);

        // 2. Sum of all category & computed buckets === totalSGD
        const sumBuckets = Object.values(ledger.byCategory).reduce(
          (acc, v) => acc.plus(v),
          new Big(0),
        );
        expect(ledger.totalSGD.minus(sumBuckets).abs().toNumber()).toBeLessThan(EPS);

        // 3. Money flow sources sum === totalSGD
        const sumAccounts = ledger.sources.byAccount.reduce(
          (acc, a) => acc.plus(a.sgd),
          new Big(0),
        );
        const sumWalletFunding = ledger.sources.walletFunding.reduce(
          (acc, w) => acc.plus(w.netSgd),
          new Big(0),
        );
        const sourcesTotal = sumAccounts
          .plus(sumWalletFunding)
          .plus(ledger.sources.settlements.paidSgd)
          .minus(ledger.sources.settlements.receivedSgd);
        expect(ledger.totalSGD.minus(sourcesTotal).abs().toNumber()).toBeLessThan(EPS);

        // 4. bookingsSGD + groundSGD === spentSoFarSGD, and
        //    spentSoFarSGD + leftoverSGD - openingSGD + unsettledSGD + fxDifferenceSGD === totalSGD
        const spentCheck = ledger.spending.bookingsSGD.plus(ledger.spending.groundSGD);
        expect(ledger.spending.spentSoFarSGD.minus(spentCheck).abs().toNumber()).toBeLessThan(EPS);
        const totalFromSpending = ledger.spending.spentSoFarSGD
          .plus(ledger.spending.leftoverSGD)
          .minus(ledger.spending.openingSGD)
          .plus(ledger.group.unsettledSGD)
          .plus(ledger.fxDifferenceSGD);
        expect(ledger.totalSGD.minus(totalFromSpending).abs().toNumber()).toBeLessThan(EPS);
        // 5. unsettledSGD + adjustmentSGD === groupDelta (G - S)
        expect(
          ledger.group.unsettledSGD
            .plus(ledger.group.adjustmentSGD)
            .minus(groupDelta)
            .abs()
            .toNumber(),
        ).toBeLessThan(EPS);
      }),
      { numRuns: 1000 },
    );
  });
});
