import Big from 'big.js';
import { describe, expect, it } from 'vitest';
import { computeTripLedger } from '../ledger';
import type { Account, Trip, TripData, Wallet } from '../types';
import { backupFileSchema, expenseSchema } from '../validation';

const NOW = 1_700_000_000_000;

const ACCOUNTS: Account[] = [
  { id: 'dbs', name: 'DBS Altitude', kind: 'card', billingCurrency: 'SGD', createdAt: NOW, updatedAt: NOW },
  { id: 'maybank', name: 'Maybank Visa', kind: 'card', billingCurrency: 'MYR', createdAt: NOW, updatedAt: NOW },
];

function baseTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-vn',
    name: 'Vietnam 2026',
    emoji: '🇻🇳',
    places: ['Hanoi', 'Da Nang'],
    startDate: '2026-12-18',
    endDate: '2026-12-22',
    unitSize: 2,
    isGroupTrip: true,
    rates: { MYR: '3.30', VND: '19000' },
    defaultCurrency: 'VND',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function expectClose(actual: Big, expected: Big, eps = 1e-9) {
  expect(actual.minus(expected).abs().toNumber()).toBeLessThan(eps);
}

describe('computeTripLedger', () => {
  it('computes the full Vietnam fixture accurately and balances both ledgers', () => {
    const vndCash: Wallet = {
      id: 'w-cash',
      tripId: 'trip-vn',
      name: 'VND Cash',
      kind: 'cash',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const revVnd: Wallet = {
      id: 'w-rev',
      tripId: 'trip-vn',
      name: 'Revolut VND',
      kind: 'app',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const data: TripData = {
      trip: baseTrip(),
      wallets: [vndCash, revVnd],
      transfers: [
        // RM600 -> 3.4M VND cash
        {
          id: 'tr-1',
          tripId: 'trip-vn',
          walletId: 'w-cash',
          date: '2026-12-18',
          type: 'fund',
          homeAmount: 60_000, // MYR 600.00
          homeCurrency: 'MYR',
          localAmount: 3_400_000,
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Revolut: SGD 100 -> 1.88M VND, convert back 225,600 VND -> SGD 12
        {
          id: 'tr-2',
          tripId: 'trip-vn',
          walletId: 'w-rev',
          date: '2026-12-18',
          type: 'fund',
          homeAmount: 10_000, // SGD 100.00
          homeCurrency: 'SGD',
          localAmount: 1_880_000,
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'tr-3',
          tripId: 'trip-vn',
          walletId: 'w-rev',
          date: '2026-12-22',
          type: 'convertBack',
          homeAmount: 1_200, // SGD 12.00
          homeCurrency: 'SGD',
          localAmount: 225_600,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      expenses: [
        // Flights: SGD 420 on DBS
        {
          id: 'e-flights',
          tripId: 'trip-vn',
          date: '2026-10-01',
          category: 'flights',
          description: 'SIN-HAN Return',
          currency: 'SGD',
          share: 42_000,
          paidBy: 'me',
          payment: { method: 'account', accountId: 'dbs', total: 42_000 },
          flight: {
            origin: 'SIN',
            destination: 'HAN',
            departDate: '2026-12-18',
            returnDate: '2026-12-22',
            pax: 2,
          },
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Hotel: MYR 750 on Maybank (Trip.com)
        {
          id: 'e-hotel',
          tripId: 'trip-vn',
          date: '2026-10-15',
          place: 'Hanoi',
          category: 'accommodation',
          description: 'Old Quarter Hotel',
          currency: 'MYR',
          share: 75_000,
          paidBy: 'me',
          payment: { method: 'account', accountId: 'maybank', total: 75_000 },
          stay: { city: 'Hanoi', nights: 4, guests: 2 },
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Group dinner: 1M VND from cash, our share 400k -> friends owe us 600k
        {
          id: 'e-dinner',
          tripId: 'trip-vn',
          date: '2026-12-19',
          place: 'Hanoi',
          category: 'food',
          description: 'Group Pho & Grill',
          currency: 'VND',
          share: 400_000,
          paidBy: 'me',
          payment: { method: 'wallet', walletId: 'w-cash', total: 1_000_000 },
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Friend paid lunch: our share 200k VND -> we owe 200k
        {
          id: 'e-lunch',
          tripId: 'trip-vn',
          date: '2026-12-19',
          place: 'Hanoi',
          category: 'food',
          description: 'Banh Mi Lunch',
          currency: 'VND',
          share: 200_000,
          paidBy: 'friend',
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Card tap: 500k VND on Maybank, billed MYR 89.40
        {
          id: 'e-card',
          tripId: 'trip-vn',
          date: '2026-12-20',
          place: 'Da Nang',
          category: 'activities',
          description: 'Ba Na Hills',
          currency: 'VND',
          share: 500_000,
          paidBy: 'me',
          payment: { method: 'account', accountId: 'maybank', total: 500_000, billedAmount: 8940 },
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Revolut spend: full remaining 1,654,400 VND -> SGD 88.00
        {
          id: 'e-rev',
          tripId: 'trip-vn',
          date: '2026-12-20',
          place: 'Da Nang',
          category: 'transport',
          description: 'Grab & Transfers',
          currency: 'VND',
          share: 1_654_400,
          paidBy: 'me',
          payment: { method: 'wallet', walletId: 'w-rev', total: 1_654_400 },
          createdAt: NOW,
          updatedAt: NOW,
        },
        // Shopping (included normally in ground spend): 400k VND from cash
        {
          id: 'e-shop',
          tripId: 'trip-vn',
          date: '2026-12-21',
          place: 'Da Nang',
          category: 'shopping',
          description: 'Coffee Beans',
          currency: 'VND',
          share: 400_000,
          paidBy: 'me',
          payment: { method: 'wallet', walletId: 'w-cash', total: 400_000 },
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      balanceChecks: [
        // Cash expected = 3.4M - 1M - 400k = 2.0M; counted 1.9M -> 100k unlogged, 1.9M leftover
        {
          id: 'bc-1',
          tripId: 'trip-vn',
          walletId: 'w-cash',
          date: '2026-12-21',
          counted: 1_900_000,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      settlements: [
        // Net owed = 400k VND; friend PayNows SGD 21.00
        {
          id: 'st-1',
          tripId: 'trip-vn',
          date: '2026-12-23',
          direction: 'received',
          amount: 2_100, // SGD 21.00
          currency: 'SGD',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    };

    const ledger = computeTripLedger(data, ACCOUNTS);

    // Exact wallet-side total:
    // 420 (flights) + 88 (revolut net) - 21 (settlement received) + (600 + 750 + 89.40) / 3.30
    const expectedTotal = new Big(487).plus(new Big('1439.40').div('3.30'));
    expectClose(ledger.totalSGD, expectedTotal);

    // Wallets
    const cashState = ledger.wallets.find((w) => w.wallet.id === 'w-cash')!;
    const revState = ledger.wallets.find((w) => w.wallet.id === 'w-rev')!;
    expect(cashState.expectedLocal).toBe(2_000_000);
    expect(cashState.unloggedLocal).toBe(100_000);
    expect(cashState.remainingLocal).toBe(1_900_000);
    expectClose(cashState.netCostSGD, new Big(600).div('3.30'));

    expect(revState.netLocalAcquired).toBe(1_654_400);
    expect(revState.remainingLocal).toBe(0);
    expectClose(revState.netCostSGD, new Big(88));

    // Categories
    expectClose(ledger.byCategory.flights, new Big(420));
    expectClose(ledger.byCategory.accommodation, new Big(750).div('3.30'));
    expectClose(ledger.byCategory.transport, new Big(88));
    expectClose(ledger.byCategory.activities, new Big('89.40').div('3.30'));

    // Spending split: bookings vs on-the-ground (incl. shopping + unlogged, excl. leftover)
    const expectedBookingsSGD = new Big(420).plus(new Big(750).div('3.30'));
    const expectedShopSGD = new Big(600).div('3.30').div(3_400_000).times(400_000);
    expectClose(ledger.spending.bookingsSGD, expectedBookingsSGD);
    expectClose(ledger.spending.groundByCategory.shopping, expectedShopSGD);
    expectClose(ledger.spending.spentSoFarSGD, expectedBookingsSGD.plus(ledger.spending.groundSGD));
    // spentSoFar excludes leftover cash and settlement adjustment
    expectClose(
      ledger.totalSGD,
      ledger.spending.spentSoFarSGD
        .plus(ledger.spending.leftoverSGD)
        .plus(ledger.group.adjustmentSGD),
    );
    expect(ledger.tripDays).toBe(5);
    expectClose(ledger.perPersonSGD, ledger.totalSGD.div(2));
    // perDaySGD is ground spend per day (excludes flights & accommodation)
    expectClose(ledger.perDaySGD!, ledger.spending.groundSGD.div(5));

    // Group balances
    expect(ledger.group.owedLocal).toEqual({ VND: 600_000 });
    expect(ledger.group.oweLocal).toEqual({ VND: 200_000 });
    expect(ledger.group.netLocal).toEqual({ VND: 400_000 });
    expect(ledger.group.isSettled).toBe(true);
    expectClose(ledger.group.settledSGD, new Big(21));
    expectClose(ledger.group.unsettledSGD, new Big(0));
    // Settlement adjustment = netValuedSGD - 21
    expectClose(ledger.group.adjustmentSGD, ledger.group.netValuedSGD.minus(21));

    // Reconciliation identity: sum of all categories + computed buckets === totalSGD
    const sumAllBuckets = Object.values(ledger.byCategory).reduce((acc, v) => acc.plus(v), new Big(0));
    expectClose(sumAllBuckets, ledger.totalSGD);

    // Place breakdown populated for expenses with place set
    expect(ledger.byPlace.map((p) => p.place).sort()).toEqual(['Da Nang', 'Hanoi']);
    expect(ledger.estimated.count).toBe(0);
    expect(ledger.warnings).toHaveLength(0);
  });

  it('handles unequal group splits (43k share of 100k bill) and friend-paid 55k lunch', () => {
    const wallet: Wallet = {
      id: 'w-cash',
      tripId: 'trip-vn',
      name: 'VND Cash',
      kind: 'cash',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const ledger = computeTripLedger(
      {
        trip: baseTrip(),
        wallets: [wallet],
        transfers: [
          {
            id: 'tr-1',
            tripId: 'trip-vn',
            walletId: 'w-cash',
            date: '2026-12-18',
            type: 'fund',
            homeAmount: 10_000, // SGD 100
            homeCurrency: 'SGD',
            localAmount: 2_000_000, // 1 SGD = 20,000 VND
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        expenses: [
          {
            id: 'e-1',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Dinner (unequal split)',
            currency: 'VND',
            share: 43_000,
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-cash', total: 100_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 'e-2',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Lunch (friend paid)',
            currency: 'VND',
            share: 55_000,
            paidBy: 'friend',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );

    // Wallet drops by full 100k (friend lunch doesn't touch wallet)
    expect(ledger.wallets[0].expectedLocal).toBe(1_900_000);
    // Food = (43k + 55k) / 20,000 = 98k / 20,000 = SGD 4.90
    expectClose(ledger.byCategory.food, new Big('4.90'));
    // Group: owed 57k, owe 55k -> net +2k VND = SGD 0.10 unsettled
    expect(ledger.group.owedLocal).toEqual({ VND: 57_000 });
    expect(ledger.group.oweLocal).toEqual({ VND: 55_000 });
    expect(ledger.group.netLocal).toEqual({ VND: 2_000 });
    expect(ledger.group.isSettled).toBe(false);
    expectClose(ledger.group.unsettledSGD, new Big('0.10'));
    expectClose(ledger.totalSGD, new Big(100));
    // Spent so far is SGD 4.90 (excludes the 1.9M VND still on hand and unsettled group balance)
    expectClose(ledger.spending.spentSoFarSGD, new Big('4.90'));
  });

  it('marks group balance as all square when multi-round group payments net to zero', () => {
    // 4-person group, our unit = 2:
    // 1) I paid 100k split equally -> our share 50k, owed +50k
    // 2) Friend A paid 60k on group's behalf -> our share 30k, owe +30k
    // 3) Friend B paid 40k on group's behalf -> our share 20k, owe +20k
    // Net = 50k - 30k - 20k = 0 -> all square, no settlement needed!
    const wallet: Wallet = {
      id: 'w-cash',
      tripId: 'trip-vn',
      name: 'VND Cash',
      kind: 'cash',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const ledger = computeTripLedger(
      {
        trip: baseTrip({ unitSize: 2, isGroupTrip: true }),
        wallets: [wallet],
        transfers: [
          {
            id: 'tr-1',
            tripId: 'trip-vn',
            walletId: 'w-cash',
            date: '2026-12-18',
            type: 'fund',
            homeAmount: 10_000, // SGD 100
            homeCurrency: 'SGD',
            localAmount: 2_000_000, // 20,000 VND / SGD
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        expenses: [
          {
            id: 'e-1',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Dinner I paid',
            currency: 'VND',
            share: 50_000,
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-cash', total: 100_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 'e-2',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Friend A paid',
            currency: 'VND',
            share: 30_000,
            paidBy: 'friend',
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 'e-3',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'transport',
            description: 'Friend B paid',
            currency: 'VND',
            share: 20_000,
            paidBy: 'friend',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );

    expect(ledger.group.owedLocal).toEqual({ VND: 50_000 });
    expect(ledger.group.oweLocal).toEqual({ VND: 50_000 });
    expect(ledger.group.netLocal).toEqual({});
    expect(ledger.group.isSettled).toBe(true);
    expectClose(ledger.group.netValuedSGD, new Big(0));
    expectClose(ledger.group.unsettledSGD, new Big(0));
    expectClose(ledger.group.adjustmentSGD, new Big(0));
    // Our total shares = 50k + 30k + 20k = 100k VND = SGD 5.00
    expectClose(ledger.spending.spentSoFarSGD, new Big('5.00'));
    expectClose(ledger.spending.groundSGD, new Big('5.00'));
  });

  it('values opening cash at fallback rate for Spending while keeping Trip Total at SGD 0', () => {
    const wallet: Wallet = {
      id: 'w-jpy',
      tripId: 'trip-jp',
      name: 'JPY Cash',
      kind: 'cash',
      currency: 'JPY',
      openingBalance: 15_000, // carried over from an earlier trip
      createdAt: NOW,
      updatedAt: NOW,
    };

    const ledger = computeTripLedger(
      {
        trip: baseTrip({ id: 'trip-jp', rates: { MYR: '3.30', JPY: '115' } }),
        wallets: [wallet],
        transfers: [],
        expenses: [
          {
            id: 'e-ramen',
            tripId: 'trip-jp',
            date: '2026-12-19',
            category: 'food',
            description: 'Ramen',
            currency: 'JPY',
            share: 2_000,
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-jpy', total: 2_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );

    expectClose(ledger.totalSGD, new Big(0));
    expectClose(ledger.byCategory.food, new Big(2_000).div(115));
    expectClose(ledger.spending.openingSGD, new Big(15_000).div(115));
    expectClose(ledger.spending.leftoverSGD, new Big(13_000).div(115));
    expect(ledger.wallets[0].expectedLocal).toBe(13_000);
    expect(ledger.wallets[0].rateSource).toBe('fallback');
    expect(ledger.warnings).toHaveLength(0);
    const sumAllBuckets = Object.values(ledger.byCategory).reduce((acc, v) => acc.plus(v), new Big(0));
    expectClose(sumAllBuckets, ledger.totalSGD);
  });

  it('excludes opening balance and convert-backs from wallet effective rate and handles extreme opening-only convert-back', () => {
    // 1. Mixed opening (100 CNY) + fund (SGD 320 -> 1,600 CNY = 5.0 CNY/SGD)
    const mixedWallet: Wallet = {
      id: 'w-cny',
      tripId: 'trip-cn',
      name: 'CNY Cash',
      kind: 'cash',
      currency: 'CNY',
      openingBalance: 10_000, // 100.00 CNY
      createdAt: NOW,
      updatedAt: NOW,
    };

    const mixedLedger = computeTripLedger(
      {
        trip: baseTrip({ id: 'trip-cn', rates: { MYR: '3.30', CNY: '5.50' } }),
        wallets: [mixedWallet],
        transfers: [
          {
            id: 'tr-1',
            tripId: 'trip-cn',
            walletId: 'w-cny',
            date: '2026-12-18',
            type: 'fund',
            homeAmount: 32_000, // SGD 320
            homeCurrency: 'SGD',
            localAmount: 160_000, // 1,600.00 CNY -> 5.0 CNY/SGD (SGD 0.20/CNY)
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        expenses: [
          {
            id: 'e-1',
            tripId: 'trip-cn',
            date: '2026-12-19',
            category: 'food',
            description: 'Hotpot',
            currency: 'CNY',
            share: 150_000, // 1,500 CNY -> SGD 300.00 (not diluted!)
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-cny', total: 150_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );

    expectClose(mixedLedger.wallets[0].effectiveRatePerSGD!, new Big(5));
    expectClose(mixedLedger.byCategory.food, new Big(300));
    expectClose(mixedLedger.spending.leftoverSGD, new Big(40)); // 200 CNY remaining
    expectClose(mixedLedger.spending.openingSGD, new Big(20)); // 100 CNY opening
    expectClose(mixedLedger.totalSGD, new Big(320)); // 300 + 40 - 20 = 320

    // 2. Extreme case: opening-only wallet (1,000 CNY, 0 top-ups, trip rate 5.0 CNY/SGD),
    // front 300 CNY for friend (200 CNY own share), receive SGD 61, convert back remaining 500 CNY -> SGD 97
    const openingOnlyWallet: Wallet = {
      id: 'w-open',
      tripId: 'trip-cn',
      name: 'CNY Carryover',
      kind: 'cash',
      currency: 'CNY',
      openingBalance: 100_000, // 1,000.00 CNY
      createdAt: NOW,
      updatedAt: NOW,
    };

    const extremeLedger = computeTripLedger(
      {
        trip: baseTrip({ id: 'trip-cn', rates: { MYR: '3.30', CNY: '5.00' } }),
        wallets: [openingOnlyWallet],
        transfers: [
          {
            id: 'tr-cb',
            tripId: 'trip-cn',
            walletId: 'w-open',
            date: '2026-12-22',
            type: 'convertBack',
            homeAmount: 9_700, // SGD 97.00
            homeCurrency: 'SGD',
            localAmount: 50_000, // 500.00 CNY
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        expenses: [
          {
            id: 'e-dinner',
            tripId: 'trip-cn',
            date: '2026-12-19',
            category: 'food',
            description: 'Dinner',
            currency: 'CNY',
            share: 20_000, // 200 CNY -> SGD 40
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-open', total: 50_000 }, // 500 CNY (300 fronted)
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [
          {
            id: 'st-1',
            tripId: 'trip-cn',
            date: '2026-12-21',
            direction: 'received',
            amount: 6_100, // SGD 61.00
            currency: 'SGD',
            cleared: [{ currency: 'CNY', amount: 30_000 }],
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      },
      ACCOUNTS,
    );

    expectClose(extremeLedger.byCategory.food, new Big(40));
    expectClose(extremeLedger.spending.openingSGD, new Big(200));
    expectClose(extremeLedger.spending.leftoverSGD, new Big(0));
    expectClose(extremeLedger.group.adjustmentSGD, new Big(-1)); // 60 - 61
    expectClose(extremeLedger.fxDifferenceSGD, new Big(2)); // -1 settlement + 3 convertBack
    expectClose(extremeLedger.totalSGD, new Big(-158)); // -97 convertBack - 61 received
    const extremeBuckets = Object.values(extremeLedger.byCategory).reduce(
      (acc, v) => acc.plus(v),
      new Big(0),
    );
    expectClose(extremeBuckets, extremeLedger.totalSGD);

    // 3. Fallback skips billed card taps and uses trip.rates when no funded wallet exists
    const noWalletLedger = computeTripLedger(
      {
        trip: baseTrip({ id: 'trip-cn', rates: { MYR: '3.30', CNY: '5.00' } }),
        wallets: [],
        transfers: [],
        expenses: [
          {
            id: 'e-card-markup',
            tripId: 'trip-cn',
            date: '2026-12-18',
            category: 'shopping',
            description: 'Card with bank FX markup',
            currency: 'CNY',
            share: 50_000, // 500 CNY
            paidBy: 'me',
            payment: { method: 'account', accountId: 'dbs', total: 50_000, billedAmount: 11_000 }, // SGD 110 (4.545)
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 'e-friend',
            tripId: 'trip-cn',
            date: '2026-12-19',
            category: 'food',
            description: 'Friend lunch',
            currency: 'CNY',
            share: 50_000, // 500 CNY -> should use trip.rates.CNY (5.00 -> SGD 100), NOT card markup
            paidBy: 'friend',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );
    expectClose(noWalletLedger.byCategory.food, new Big(100));
  });

  it('preserves FX spread in fxDifferenceSGD when a wallet is 100% converted back', () => {
    const rev: Wallet = {
      id: 'w-rev',
      tripId: 'trip-vn',
      name: 'Revolut VND',
      kind: 'app',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const ledger = computeTripLedger(
      {
        trip: baseTrip(),
        wallets: [rev],
        transfers: [
          {
            id: 't1',
            tripId: 'trip-vn',
            walletId: 'w-rev',
            date: '2026-12-18',
            type: 'fund',
            homeAmount: 10_000, // SGD 100
            homeCurrency: 'SGD',
            localAmount: 1_880_000,
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 't2',
            tripId: 'trip-vn',
            walletId: 'w-rev',
            date: '2026-12-20',
            type: 'convertBack',
            homeAmount: 9_800, // SGD 98 -> SGD 2 FX spread
            homeCurrency: 'SGD',
            localAmount: 1_880_000,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        expenses: [],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );

    expectClose(ledger.totalSGD, new Big(2));
    expectClose(ledger.byCategory.leftover, new Big(0));
    expectClose(ledger.fxDifferenceSGD, new Big(2));
    expectClose(ledger.byCategory.settlementAdjustment, new Big(2));
    expect(ledger.warnings).toHaveLength(0);
  });

  it('tracks estimated foreign card taps and falls back through wallet -> trip rate', () => {
    const ledger = computeTripLedger(
      {
        trip: baseTrip({ rates: { MYR: '3.30', CNY: '5.30' } }),
        wallets: [],
        transfers: [],
        expenses: [
          {
            id: 'e-est',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Dim Sum (unbilled)',
            currency: 'CNY',
            share: 53_000, // CNY 530.00 -> SGD 100.00 at trip rate 5.30
            paidBy: 'me',
            payment: { method: 'account', accountId: 'dbs', total: 53_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [],
      },
      ACCOUNTS,
    );

    expect(ledger.estimated.count).toBe(1);
    expect(ledger.estimated.expenseIds).toEqual(['e-est']);
    expectClose(ledger.estimated.sgd, new Big(100));
    expectClose(ledger.totalSGD, new Big(100));
  });

  it('handles refunds (negative expenses) and post-check wallet expenses correctly', () => {
    const cash: Wallet = {
      id: 'w-cash',
      tripId: 'trip-vn',
      name: 'VND Cash',
      kind: 'cash',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const ledger = computeTripLedger(
      {
        trip: baseTrip(),
        wallets: [cash],
        transfers: [
          {
            id: 't1',
            tripId: 'trip-vn',
            walletId: 'w-cash',
            date: '2026-12-18',
            type: 'fund',
            homeAmount: 10_000, // SGD 100
            homeCurrency: 'SGD',
            localAmount: 1_000_000, // 1 SGD = 10,000 VND
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        expenses: [
          // Refund on card
          {
            id: 'e-hotel',
            tripId: 'trip-vn',
            date: '2026-12-18',
            category: 'accommodation',
            description: 'Hotel Booking',
            currency: 'SGD',
            share: 20_000,
            paidBy: 'me',
            payment: { method: 'account', accountId: 'dbs', total: 20_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 'e-refund',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'accommodation',
            description: 'Partial Refund',
            currency: 'SGD',
            share: -5_000,
            paidBy: 'me',
            payment: { method: 'account', accountId: 'dbs', total: -5_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
          // Cash expense before balance check
          {
            id: 'e-day1',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Day 1 Food',
            currency: 'VND',
            share: 200_000,
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-cash', total: 200_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
          // Cash expense AFTER balance check
          {
            id: 'e-day2',
            tripId: 'trip-vn',
            date: '2026-12-20',
            category: 'transport',
            description: 'Day 2 Taxi',
            currency: 'VND',
            share: 150_000,
            paidBy: 'me',
            payment: { method: 'wallet', walletId: 'w-cash', total: 150_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [
          // On Dec 19 expected = 1,000,000 - 200,000 = 800,000; counted 750,000 -> 50k unlogged
          {
            id: 'bc-1',
            tripId: 'trip-vn',
            walletId: 'w-cash',
            date: '2026-12-19',
            counted: 750_000,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        settlements: [],
      },
      ACCOUNTS,
    );

    expectClose(ledger.byCategory.accommodation, new Big(150));
    expect(ledger.wallets[0].unloggedLocal).toBe(50_000);
    // Remaining = counted (750k) - day2 taxi (150k) = 600k
    expect(ledger.wallets[0].remainingLocal).toBe(600_000);
    expectClose(ledger.totalSGD, new Big(250)); // 100 wallet + 150 net card
  });

  it('validates expense and backup schemas with Zod', () => {
    const invalidMeWithoutPayment = expenseSchema.safeParse({
      id: 'e1',
      tripId: 't1',
      date: '2026-12-20',
      category: 'food',
      description: 'Pho',
      currency: 'VND',
      share: 50_000,
      paidBy: 'me',
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(invalidMeWithoutPayment.success).toBe(false);

    const validBackup = backupFileSchema.safeParse({
      app: 'travel-expense-tracker',
      schemaVersion: 1,
      exportedAt: '2026-12-20T12:00:00Z',
      tables: {
        trips: [baseTrip()],
        accounts: ACCOUNTS,
        wallets: [],
        transfers: [],
        expenses: [],
        settlements: [],
        balanceChecks: [],
      },
    });
    expect(validBackup.success).toBe(true);
  });

  it('settles 1M VND (~SGD 100) cleanly for SGD 99 or SGD 101 in both directions', () => {
    const wallet: Wallet = {
      id: 'w-cash',
      tripId: 'trip-vn',
      name: 'VND Cash',
      kind: 'cash',
      currency: 'VND',
      openingBalance: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };

    // Case A: I owe 1M VND (~SGD 100 at trip rate 10,000)
    const oweTrip = baseTrip({ rates: { MYR: '3.30', VND: '10000' } });
    const oweExpense = {
      id: 'e-owe',
      tripId: 'trip-vn',
      date: '2026-12-19',
      category: 'food' as const,
      description: 'Group Dinner',
      currency: 'VND',
      share: 1_000_000,
      paidBy: 'friend' as const,
      createdAt: NOW,
      updatedAt: NOW,
    };

    for (const [paidMinor, expectedAdj, expectedTotal] of [
      [9_900, '-1', '99'],
      [10_100, '1', '101'],
    ] as const) {
      const ledger = computeTripLedger(
        {
          trip: oweTrip,
          wallets: [],
          transfers: [],
          expenses: [oweExpense],
          balanceChecks: [],
          settlements: [
            {
              id: 'st-1',
              tripId: 'trip-vn',
              date: '2026-12-23',
              direction: 'paid',
              amount: paidMinor,
              currency: 'SGD',
              cleared: [{ currency: 'VND', amount: -1_000_000 }],
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
        },
        ACCOUNTS,
      );

      expect(ledger.group.remainingLocal).toEqual({});
      expect(ledger.group.isSettled).toBe(true);
      expectClose(ledger.group.unsettledSGD, new Big(0));
      expectClose(ledger.group.adjustmentSGD, new Big(expectedAdj));
      expectClose(ledger.totalSGD, new Big(expectedTotal));
    }

    // Case B: Friends owe me 1M VND (~SGD 100 funded into cash wallet)
    for (const [recMinor, expectedAdj, expectedTotal] of [
      [9_900, '1', '1'],
      [10_100, '-1', '-1'],
    ] as const) {
      const ledger = computeTripLedger(
        {
          trip: oweTrip,
          wallets: [wallet],
          transfers: [
            {
              id: 'tr-1',
              tripId: 'trip-vn',
              walletId: 'w-cash',
              date: '2026-12-18',
              type: 'fund',
              homeAmount: 10_000, // SGD 100
              homeCurrency: 'SGD',
              localAmount: 1_000_000,
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          expenses: [
            {
              id: 'e-owed',
              tripId: 'trip-vn',
              date: '2026-12-19',
              category: 'food',
              description: 'Fronted Dinner',
              currency: 'VND',
              share: 0,
              paidBy: 'me',
              payment: { method: 'wallet', walletId: 'w-cash', total: 1_000_000 },
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
          balanceChecks: [],
          settlements: [
            {
              id: 'st-1',
              tripId: 'trip-vn',
              date: '2026-12-23',
              direction: 'received',
              amount: recMinor,
              currency: 'SGD',
              cleared: [{ currency: 'VND', amount: 1_000_000 }],
              createdAt: NOW,
              updatedAt: NOW,
            },
          ],
        },
        ACCOUNTS,
      );

      expect(ledger.group.remainingLocal).toEqual({});
      expect(ledger.group.isSettled).toBe(true);
      expectClose(ledger.group.unsettledSGD, new Big(0));
      expectClose(ledger.group.adjustmentSGD, new Big(expectedAdj));
      expectClose(ledger.totalSGD, new Big(expectedTotal));
    }
  });

  it('supports pre-trip settlement, new trip expenses, and partial multi-person settlements', () => {
    const trip = baseTrip({ rates: { MYR: '3.30', VND: '10000' } });

    const preTripExpenses = [
      // Friend paid my flight SGD 300
      {
        id: 'e-flight',
        tripId: 'trip-vn',
        date: '2026-10-01',
        category: 'flights' as const,
        description: 'Flight',
        currency: 'SGD',
        share: 30_000,
        paidBy: 'friend' as const,
        createdAt: NOW,
        updatedAt: NOW,
      },
      // I paid hotel SGD 400 (my share 200, friends' share 200)
      {
        id: 'e-hotel',
        tripId: 'trip-vn',
        date: '2026-10-02',
        category: 'accommodation' as const,
        description: 'Hotel',
        currency: 'SGD',
        share: 20_000,
        paidBy: 'me' as const,
        payment: { method: 'account' as const, accountId: 'dbs', total: 40_000 },
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];

    const preTripSettlement = {
      id: 'st-pre',
      tripId: 'trip-vn',
      date: '2026-10-05',
      direction: 'paid' as const,
      amount: 10_000, // SGD 100
      currency: 'SGD' as const,
      cleared: [{ currency: 'SGD', amount: -10_000 }],
      createdAt: NOW,
      updatedAt: NOW,
    };

    // 1. After pre-trip settlement -> Settled!
    const l1 = computeTripLedger(
      {
        trip,
        wallets: [],
        transfers: [],
        expenses: preTripExpenses,
        balanceChecks: [],
        settlements: [preTripSettlement],
      },
      ACCOUNTS,
    );
    expect(l1.group.remainingLocal).toEqual({});
    expect(l1.group.isSettled).toBe(true);
    expectClose(l1.group.unsettledSGD, new Big(0));
    expectClose(l1.group.adjustmentSGD, new Big(0));

    // 2. During trip: friend pays 1M VND dinner (~SGD 100) -> reopens ONLY VND!
    const tripDinner = {
      id: 'e-dinner',
      tripId: 'trip-vn',
      date: '2026-12-19',
      category: 'food' as const,
      description: 'Trip Dinner',
      currency: 'VND',
      share: 1_000_000,
      paidBy: 'friend' as const,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const l2 = computeTripLedger(
      {
        trip,
        wallets: [],
        transfers: [],
        expenses: [...preTripExpenses, tripDinner],
        balanceChecks: [],
        settlements: [preTripSettlement],
      },
      ACCOUNTS,
    );
    expect(l2.group.remainingLocal).toEqual({ VND: -1_000_000 });
    expect(l2.group.isSettled).toBe(false);
    expectClose(l2.group.unsettledSGD, new Big(-100));
    expectClose(l2.group.adjustmentSGD, new Big(0));

    // 3. Partial settlement #1 to Alice: clear 400k VND, paid SGD 39.50
    const aliceSettlement = {
      id: 'st-alice',
      tripId: 'trip-vn',
      date: '2026-12-23',
      direction: 'paid' as const,
      amount: 3_950,
      currency: 'SGD' as const,
      cleared: [{ currency: 'VND', amount: -400_000 }],
      note: 'Alice',
      createdAt: NOW + 1,
      updatedAt: NOW + 1,
    };

    const l3 = computeTripLedger(
      {
        trip,
        wallets: [],
        transfers: [],
        expenses: [...preTripExpenses, tripDinner],
        balanceChecks: [],
        settlements: [preTripSettlement, aliceSettlement],
      },
      ACCOUNTS,
    );
    expect(l3.group.remainingLocal).toEqual({ VND: -600_000 });
    expect(l3.group.isSettled).toBe(false);
    expectClose(l3.group.unsettledSGD, new Big(-60));
    expectClose(l3.group.adjustmentSGD, new Big('-0.50'));
    // Spending stays untouched (500 bookings + 100 dinner = 600)
    expectClose(l3.spending.spentSoFarSGD, new Big(600));
    // Total out = 400 hotel + 100 pre-trip + 39.50 Alice = 539.50 = 600 - 60 - 0.50
    expectClose(l3.totalSGD, new Big('539.50'));

    // 4. Final settlement #2 to Bob: clear remaining 600k VND, paid SGD 59.50
    const bobSettlement = {
      id: 'st-bob',
      tripId: 'trip-vn',
      date: '2026-12-24',
      direction: 'paid' as const,
      amount: 5_950,
      currency: 'SGD' as const,
      cleared: [{ currency: 'VND', amount: -600_000 }],
      note: 'Bob',
      createdAt: NOW + 2,
      updatedAt: NOW + 2,
    };

    const l4 = computeTripLedger(
      {
        trip,
        wallets: [],
        transfers: [],
        expenses: [...preTripExpenses, tripDinner],
        balanceChecks: [],
        settlements: [preTripSettlement, aliceSettlement, bobSettlement],
      },
      ACCOUNTS,
    );
    expect(l4.group.remainingLocal).toEqual({});
    expect(l4.group.isSettled).toBe(true);
    expectClose(l4.group.unsettledSGD, new Big(0));
    expectClose(l4.group.adjustmentSGD, new Big(-1));
    expectClose(l4.totalSGD, new Big(599));
  });

  it('handles mixed-sign multi-currency settlement and ad-hoc settlements when already settled', () => {
    const trip = baseTrip({ rates: { MYR: '3.30', VND: '20000' } });

    // Friends owe +20 SGD, we owe -1,000,000 VND (~-50 SGD) -> net we owe ~30 SGD
    const ledger = computeTripLedger(
      {
        trip,
        wallets: [],
        transfers: [],
        expenses: [
          {
            id: 'e-1',
            tripId: 'trip-vn',
            date: '2026-12-18',
            category: 'transport',
            description: 'Airport Grab',
            currency: 'SGD',
            share: 2_000,
            paidBy: 'me',
            payment: { method: 'account', accountId: 'dbs', total: 4_000 },
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: 'e-2',
            tripId: 'trip-vn',
            date: '2026-12-19',
            category: 'food',
            description: 'Dinner',
            currency: 'VND',
            share: 1_000_000,
            paidBy: 'friend',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        balanceChecks: [],
        settlements: [
          // Single PayNow of SGD 29 clears BOTH +20 SGD and -1M VND
          {
            id: 'st-1',
            tripId: 'trip-vn',
            date: '2026-12-23',
            direction: 'paid',
            amount: 2_900,
            currency: 'SGD',
            cleared: [
              { currency: 'SGD', amount: 2_000 },
              { currency: 'VND', amount: -1_000_000 },
            ],
            createdAt: NOW,
            updatedAt: NOW,
          },
          // Extra ad-hoc settlement when already settled (clears: [])
          {
            id: 'st-2',
            tripId: 'trip-vn',
            date: '2026-12-24',
            direction: 'received',
            amount: 500,
            currency: 'SGD',
            cleared: [],
            note: 'Late adjustment',
            createdAt: NOW + 1,
            updatedAt: NOW + 1,
          },
        ],
      },
      ACCOUNTS,
    );

    expect(ledger.group.remainingLocal).toEqual({});
    expect(ledger.group.isSettled).toBe(true);
    expectClose(ledger.group.unsettledSGD, new Big(0));
    // G = 20 - 50 = -30; S = 5 - 29 = -24; G - S = -6
    expectClose(ledger.group.adjustmentSGD, new Big(-6));
    // Total = 40 (account) - (-24) = 64; spent = 20 + 50 = 70; 70 + (-6) = 64
    expectClose(ledger.totalSGD, new Big(64));
  });
});
