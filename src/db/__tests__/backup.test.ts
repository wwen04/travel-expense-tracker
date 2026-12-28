import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeTripLedger } from '@/domain';
import {
  BackupValidationError,
  importBackupData,
  parseBackupJson,
  serializeBackup,
} from '../backup';
import { TravelDB } from '../db';
import {
  BACKUP_REMINDER_INTERVAL_MS,
  deleteTrip,
  deleteWallet,
  getBackupStatus,
  getDefaultMyrRate,
  getTripData,
  META_KEYS,
  saveAccount,
  saveBalanceCheck,
  saveExpense,
  saveSettlement,
  saveTransfer,
  saveTrip,
  saveWallet,
  setDefaultMyrRate,
  setMeta,
} from '../repo';

describe('Dexie repo and JSON backup/restore', () => {
  let testDb: TravelDB;

  beforeEach(() => {
    testDb = new TravelDB(`test-travel-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  async function seedSampleTrip(database: TravelDB) {
    const dbs = await saveAccount(
      { name: 'DBS Altitude', kind: 'card', billingCurrency: 'SGD' },
      database,
    );
    const maybank = await saveAccount(
      { name: 'Maybank Visa', kind: 'card', billingCurrency: 'MYR' },
      database,
    );
    const trip = await saveTrip(
      {
        name: 'Vietnam 2026',
        emoji: '🇻🇳',
        places: ['Hanoi', 'Da Nang'],
        startDate: '2026-12-18',
        endDate: '2026-12-22',
        unitSize: 2,
        isGroupTrip: true,
        rates: { MYR: '3.30', VND: '19000' },
        defaultCurrency: 'VND',
      },
      database,
    );
    const cash = await saveWallet(
      {
        tripId: trip.id,
        name: 'VND Cash',
        kind: 'cash',
        currency: 'VND',
        openingBalance: 0,
      },
      database,
    );
    await saveTransfer(
      {
        tripId: trip.id,
        walletId: cash.id,
        date: '2026-12-18',
        type: 'fund',
        homeAmount: 60_000,
        homeCurrency: 'MYR',
        localAmount: 3_400_000,
      },
      database,
    );
    await saveExpense(
      {
        tripId: trip.id,
        date: '2026-12-19',
        place: 'Hanoi',
        category: 'food',
        description: 'Group Dinner',
        currency: 'VND',
        share: 43_000,
        paidBy: 'me',
        payment: { method: 'wallet', walletId: cash.id, total: 100_000 },
      },
      database,
    );
    await saveExpense(
      {
        tripId: trip.id,
        date: '2026-12-19',
        place: 'Hanoi',
        category: 'food',
        description: 'Friend Lunch',
        currency: 'VND',
        share: 55_000,
        paidBy: 'friend',
      },
      database,
    );
    await saveBalanceCheck(
      {
        tripId: trip.id,
        walletId: cash.id,
        date: '2026-12-20',
        counted: 3_250_000,
      },
      database,
    );
    await saveSettlement(
      {
        tripId: trip.id,
        date: '2026-12-23',
        direction: 'received',
        amount: 200,
        currency: 'SGD',
        cleared: [{ currency: 'VND', amount: 2_000 }],
      },
      database,
    );
    await setDefaultMyrRate('3.28', database);
    return { dbs, maybank, trip, cash };
  }

  it('cascades deleteTrip and deleteWallet without harming sibling trips or global accounts', async () => {
    const { trip } = await seedSampleTrip(testDb);
    const otherTrip = await saveTrip(
      {
        name: 'Guangzhou',
        places: ['Guangzhou'],
        unitSize: 2,
        isGroupTrip: false,
        rates: { MYR: '3.30', CNY: '5.30' },
      },
      testDb,
    );
    const otherWallet = await saveWallet(
      {
        tripId: otherTrip.id,
        name: 'CNY Cash',
        kind: 'cash',
        currency: 'CNY',
        openingBalance: 10_000,
      },
      testDb,
    );
    await saveBalanceCheck(
      { tripId: otherTrip.id, walletId: otherWallet.id, date: '2026-08-10', counted: 5_000 },
      testDb,
    );

    // Delete first trip
    await deleteTrip(trip.id, testDb);

    expect(await testDb.trips.count()).toBe(1);
    expect(await testDb.accounts.count()).toBe(2); // global accounts preserved
    expect(await testDb.wallets.where('tripId').equals(trip.id).count()).toBe(0);
    expect(await testDb.transfers.where('tripId').equals(trip.id).count()).toBe(0);
    expect(await testDb.expenses.where('tripId').equals(trip.id).count()).toBe(0);
    expect(await testDb.settlements.where('tripId').equals(trip.id).count()).toBe(0);
    expect(await testDb.balanceChecks.where('tripId').equals(trip.id).count()).toBe(0);

    // Sibling trip wallet & check still intact
    expect(await testDb.wallets.where('tripId').equals(otherTrip.id).count()).toBe(1);
    expect(await testDb.balanceChecks.where('tripId').equals(otherTrip.id).count()).toBe(1);

    // Delete sibling wallet cascades its balance check
    await deleteWallet(otherWallet.id, testDb);
    expect(await testDb.wallets.count()).toBe(0);
    expect(await testDb.balanceChecks.count()).toBe(0);
  });

  it('round-trips a full database through JSON export -> wipe -> import with identical ledger output', async () => {
    const { trip } = await seedSampleTrip(testDb);

    const beforeData = await getTripData(trip.id, testDb);
    const beforeAccounts = await testDb.accounts.toArray();
    expect(beforeData).toBeDefined();
    const beforeLedger = computeTripLedger(beforeData!, beforeAccounts);

    const { json } = await serializeBackup(testDb);

    // Import into a brand-new empty DB instance
    const restoredDb = new TravelDB(`restored-travel-${crypto.randomUUID()}`);
    try {
      const parsed = parseBackupJson(json);
      const summary = await importBackupData(parsed, restoredDb);

      expect(summary.tripCount).toBe(1);
      expect(summary.expenseCount).toBe(2);
      expect(await getDefaultMyrRate(restoredDb)).toBe('3.28');

      const afterData = await getTripData(trip.id, restoredDb);
      const afterAccounts = await restoredDb.accounts.toArray();
      expect(afterData).toBeDefined();
      const afterLedger = computeTripLedger(afterData!, afterAccounts);

      expect(afterLedger.totalSGD.toFixed(6)).toBe(beforeLedger.totalSGD.toFixed(6));
      expect(afterLedger.byCategory.food.toFixed(6)).toBe(beforeLedger.byCategory.food.toFixed(6));
      expect(afterLedger.byCategory.unlogged.toFixed(6)).toBe(
        beforeLedger.byCategory.unlogged.toFixed(6),
      );
      expect(afterLedger.group.owedLocal).toEqual(beforeLedger.group.owedLocal);
      expect(afterLedger.group.oweLocal).toEqual(beforeLedger.group.oweLocal);
      expect(afterLedger.group.clearedLocal).toEqual(beforeLedger.group.clearedLocal);
      expect(afterLedger.group.remainingLocal).toEqual(beforeLedger.group.remainingLocal);
    } finally {
      await restoredDb.delete();
    }
  });

  it('rejects malformed or invalid backup files cleanly without corrupting existing data', async () => {
    await seedSampleTrip(testDb);

    expect(() => parseBackupJson('not json {')).toThrow(BackupValidationError);

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          app: 'wrong-app',
          schemaVersion: 1,
          exportedAt: '2026-12-20T00:00:00Z',
          tables: {
            trips: [],
            accounts: [],
            wallets: [],
            transfers: [],
            expenses: [],
            settlements: [],
            balanceChecks: [],
          },
        }),
      ),
    ).toThrow(BackupValidationError);

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          app: 'travel-expense-tracker',
          schemaVersion: 99,
          exportedAt: '2026-12-20T00:00:00Z',
          tables: {
            trips: [],
            accounts: [],
            wallets: [],
            transfers: [],
            expenses: [],
            settlements: [],
            balanceChecks: [],
          },
        }),
      ),
    ).toThrow(BackupValidationError);

    // Invalid expense (paidBy: 'me' with missing payment)
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          app: 'travel-expense-tracker',
          schemaVersion: 1,
          exportedAt: '2026-12-20T00:00:00Z',
          tables: {
            trips: [],
            accounts: [],
            wallets: [],
            transfers: [],
            expenses: [
              {
                id: 'bad-exp',
                tripId: 't1',
                date: '2026-12-20',
                category: 'food',
                description: 'Broken',
                currency: 'SGD',
                share: 100,
                paidBy: 'me',
                createdAt: 1,
                updatedAt: 1,
              },
            ],
            settlements: [],
            balanceChecks: [],
          },
        }),
      ),
    ).toThrow(BackupValidationError);

    // Original data untouched
    expect(await testDb.trips.count()).toBe(1);
    expect(await testDb.expenses.count()).toBe(2);

    // Backwards compatibility: legacy backup containing excludeFromTripCost parses cleanly
    const legacy = parseBackupJson(
      JSON.stringify({
        app: 'travel-expense-tracker',
        schemaVersion: 1,
        exportedAt: '2026-12-20T00:00:00Z',
        tables: {
          trips: [],
          accounts: [],
          wallets: [],
          transfers: [],
          expenses: [
            {
              id: 'legacy-exp',
              tripId: 't1',
              date: '2026-12-20',
              category: 'shopping',
              description: 'Souvenir',
              currency: 'SGD',
              share: 1500,
              paidBy: 'friend',
              excludeFromTripCost: true,
              createdAt: 1,
              updatedAt: 1,
            },
          ],
          settlements: [],
          balanceChecks: [],
        },
      }),
    );
    expect(legacy.tables.expenses).toHaveLength(1);
    expect('excludeFromTripCost' in legacy.tables.expenses[0]).toBe(false);
  });

  it('evaluates the 7-day backup reminder accurately', async () => {
    const t0 = 1_700_000_000_000;

    // Empty DB never triggers reminder
    expect((await getBackupStatus(t0, testDb)).needsBackup).toBe(false);

    await saveTrip(
      {
        name: 'Yunnan',
        places: ['Kunming', 'Dali'],
        unitSize: 2,
        isGroupTrip: false,
        rates: { MYR: '3.30', CNY: '5.30' },
      },
      testDb,
    );
    await setMeta(META_KEYS.FIRST_DATA_AT, t0, testDb);
    await setMeta(META_KEYS.LAST_MODIFIED_AT, t0, testDb);

    // Day 3 without backup -> not overdue yet
    expect((await getBackupStatus(t0 + 3 * 86_400_000, testDb)).needsBackup).toBe(false);

    // Day 8 without ever backing up -> overdue!
    expect((await getBackupStatus(t0 + BACKUP_REMINDER_INTERVAL_MS + 1000, testDb)).needsBackup).toBe(
      true,
    );

    // After backing up on day 8 -> reminder clears
    const backupTime = t0 + BACKUP_REMINDER_INTERVAL_MS + 2000;
    await setMeta(META_KEYS.LAST_BACKUP_AT, backupTime, testDb);
    expect((await getBackupStatus(backupTime + 1000, testDb)).needsBackup).toBe(false);

    // 10 days after backup with NO new changes -> no reminder
    expect((await getBackupStatus(backupTime + 10 * 86_400_000, testDb)).needsBackup).toBe(false);

    // 10 days after backup WITH a new edit -> reminder triggers
    await setMeta(META_KEYS.LAST_MODIFIED_AT, backupTime + 5000, testDb);
    expect((await getBackupStatus(backupTime + 10 * 86_400_000, testDb)).needsBackup).toBe(true);
  });
});
