import type {
  Account,
  BalanceCheck,
  DecimalString,
  Expense,
  ID,
  Settlement,
  Transfer,
  Trip,
  TripData,
  Wallet,
} from '@/domain';
import { db, type TravelDB } from './db';

export const META_KEYS = {
  LAST_BACKUP_AT: 'lastBackupAt',
  LAST_MODIFIED_AT: 'lastModifiedAt',
  FIRST_DATA_AT: 'firstDataAt',
  DEFAULT_MYR_RATE: 'defaultMyrRate',
  THEME: 'theme',
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';

export const DEFAULT_MYR_RATE: DecimalString = '3.30';
export const BACKUP_REMINDER_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export type NewOrExisting<T extends { id: ID; createdAt: number; updatedAt: number }> = Omit<
  T,
  'id' | 'createdAt' | 'updatedAt'
> & {
  id?: ID;
  createdAt?: number;
  updatedAt?: number;
};

function generateId(): ID {
  return crypto.randomUUID();
}

async function touchModified(database: TravelDB, now: number): Promise<void> {
  const existingFirst = await database.meta.get(META_KEYS.FIRST_DATA_AT);
  if (!existingFirst) {
    await database.meta.put({ key: META_KEYS.FIRST_DATA_AT, value: now });
  }
  await database.meta.put({ key: META_KEYS.LAST_MODIFIED_AT, value: now });
}

function withTimestamps<T extends { id: ID; createdAt: number; updatedAt: number }>(
  input: NewOrExisting<T>,
  existingCreatedAt: number | undefined,
  now: number,
): T {
  return {
    ...input,
    id: input.id ?? generateId(),
    createdAt: input.createdAt ?? existingCreatedAt ?? now,
    updatedAt: now,
  } as T;
}

// -----------------------------------------------------------------------------
// Trips
// -----------------------------------------------------------------------------

export async function saveTrip(input: NewOrExisting<Trip>, database: TravelDB = db): Promise<Trip> {
  const now = Date.now();
  return database.transaction('rw', database.trips, database.meta, async () => {
    const existing = input.id ? await database.trips.get(input.id) : undefined;
    const record = withTimestamps<Trip>(input, existing?.createdAt, now);
    await database.trips.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function deleteTrip(tripId: ID, database: TravelDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction(
    'rw',
    [
      database.trips,
      database.wallets,
      database.transfers,
      database.expenses,
      database.settlements,
      database.balanceChecks,
      database.meta,
    ],
    async () => {
      await Promise.all([
        database.trips.delete(tripId),
        database.wallets.where('tripId').equals(tripId).delete(),
        database.transfers.where('tripId').equals(tripId).delete(),
        database.expenses.where('tripId').equals(tripId).delete(),
        database.settlements.where('tripId').equals(tripId).delete(),
        database.balanceChecks.where('tripId').equals(tripId).delete(),
      ]);
      await touchModified(database, now);
    },
  );
}

export async function getTripData(
  tripId: ID,
  database: TravelDB = db,
): Promise<TripData | undefined> {
  return database.transaction(
    'r',
    [
      database.trips,
      database.wallets,
      database.transfers,
      database.expenses,
      database.settlements,
      database.balanceChecks,
    ],
    async () => {
      const trip = await database.trips.get(tripId);
      if (!trip) {
        return undefined;
      }
      const [wallets, transfers, expenses, settlements, balanceChecks] = await Promise.all([
        database.wallets.where('tripId').equals(tripId).toArray(),
        database.transfers.where('tripId').equals(tripId).toArray(),
        database.expenses.where('tripId').equals(tripId).toArray(),
        database.settlements.where('tripId').equals(tripId).toArray(),
        database.balanceChecks.where('tripId').equals(tripId).toArray(),
      ]);
      return { trip, wallets, transfers, expenses, settlements, balanceChecks };
    },
  );
}

// -----------------------------------------------------------------------------
// Accounts
// -----------------------------------------------------------------------------

export async function saveAccount(
  input: NewOrExisting<Account>,
  database: TravelDB = db,
): Promise<Account> {
  const now = Date.now();
  return database.transaction('rw', database.accounts, database.meta, async () => {
    const existing = input.id ? await database.accounts.get(input.id) : undefined;
    const record = withTimestamps<Account>(input, existing?.createdAt, now);
    await database.accounts.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function archiveAccount(
  accountId: ID,
  archived = true,
  database: TravelDB = db,
): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.accounts, database.meta, async () => {
    const existing = await database.accounts.get(accountId);
    if (!existing) {
      return;
    }
    await database.accounts.put({ ...existing, archived, updatedAt: now });
    await touchModified(database, now);
  });
}

export async function deleteAccount(accountId: ID, database: TravelDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.accounts, database.meta, async () => {
    await database.accounts.delete(accountId);
    await touchModified(database, now);
  });
}

// -----------------------------------------------------------------------------
// Wallets
// -----------------------------------------------------------------------------

export async function saveWallet(
  input: NewOrExisting<Wallet>,
  database: TravelDB = db,
): Promise<Wallet> {
  const now = Date.now();
  return database.transaction('rw', database.wallets, database.meta, async () => {
    const existing = input.id ? await database.wallets.get(input.id) : undefined;
    const record = withTimestamps<Wallet>(input, existing?.createdAt, now);
    await database.wallets.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function deleteWallet(walletId: ID, database: TravelDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction(
    'rw',
    [database.wallets, database.transfers, database.balanceChecks, database.meta],
    async () => {
      await Promise.all([
        database.wallets.delete(walletId),
        database.transfers.where('walletId').equals(walletId).delete(),
        database.balanceChecks.where('walletId').equals(walletId).delete(),
      ]);
      await touchModified(database, now);
    },
  );
}

// -----------------------------------------------------------------------------
// Transfers, Expenses, Settlements, Balance Checks
// -----------------------------------------------------------------------------

export async function saveTransfer(
  input: NewOrExisting<Transfer>,
  database: TravelDB = db,
): Promise<Transfer> {
  const now = Date.now();
  return database.transaction('rw', database.transfers, database.meta, async () => {
    const existing = input.id ? await database.transfers.get(input.id) : undefined;
    const record = withTimestamps<Transfer>(input, existing?.createdAt, now);
    await database.transfers.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function deleteTransfer(transferId: ID, database: TravelDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.transfers, database.meta, async () => {
    await database.transfers.delete(transferId);
    await touchModified(database, now);
  });
}

export async function saveExpense(
  input: NewOrExisting<Expense>,
  database: TravelDB = db,
): Promise<Expense> {
  const now = Date.now();
  return database.transaction('rw', database.expenses, database.meta, async () => {
    const existing = input.id ? await database.expenses.get(input.id) : undefined;
    const record = withTimestamps<Expense>(input, existing?.createdAt, now);
    await database.expenses.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function deleteExpense(expenseId: ID, database: TravelDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.expenses, database.meta, async () => {
    await database.expenses.delete(expenseId);
    await touchModified(database, now);
  });
}

export async function saveSettlement(
  input: NewOrExisting<Settlement>,
  database: TravelDB = db,
): Promise<Settlement> {
  const now = Date.now();
  return database.transaction('rw', database.settlements, database.meta, async () => {
    const existing = input.id ? await database.settlements.get(input.id) : undefined;
    const record = withTimestamps<Settlement>(input, existing?.createdAt, now);
    await database.settlements.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function deleteSettlement(settlementId: ID, database: TravelDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.settlements, database.meta, async () => {
    await database.settlements.delete(settlementId);
    await touchModified(database, now);
  });
}

export async function saveBalanceCheck(
  input: NewOrExisting<BalanceCheck>,
  database: TravelDB = db,
): Promise<BalanceCheck> {
  const now = Date.now();
  return database.transaction('rw', database.balanceChecks, database.meta, async () => {
    const existing = input.id ? await database.balanceChecks.get(input.id) : undefined;
    const record = withTimestamps<BalanceCheck>(input, existing?.createdAt, now);
    await database.balanceChecks.put(record);
    await touchModified(database, now);
    return record;
  });
}

export async function deleteBalanceCheck(
  balanceCheckId: ID,
  database: TravelDB = db,
): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', database.balanceChecks, database.meta, async () => {
    await database.balanceChecks.delete(balanceCheckId);
    await touchModified(database, now);
  });
}

// -----------------------------------------------------------------------------
// Meta / Settings / Backup Status
// -----------------------------------------------------------------------------

export async function getMeta<T>(key: string, database: TravelDB = db): Promise<T | undefined> {
  const row = await database.meta.get(key);
  return row?.value as T | undefined;
}

export async function setMeta<T>(key: string, value: T, database: TravelDB = db): Promise<void> {
  await database.meta.put({ key, value });
}

export async function getDefaultMyrRate(database: TravelDB = db): Promise<DecimalString> {
  const saved = await getMeta<DecimalString>(META_KEYS.DEFAULT_MYR_RATE, database);
  return saved ?? DEFAULT_MYR_RATE;
}

export async function setDefaultMyrRate(
  rate: DecimalString,
  database: TravelDB = db,
): Promise<void> {
  await setMeta(META_KEYS.DEFAULT_MYR_RATE, rate, database);
}

export async function getThemePreference(database: TravelDB = db): Promise<ThemePreference> {
  const saved = await getMeta<ThemePreference>(META_KEYS.THEME, database);
  return saved ?? 'system';
}

export async function setThemePreference(
  theme: ThemePreference,
  database: TravelDB = db,
): Promise<void> {
  await setMeta(META_KEYS.THEME, theme, database);
}

export interface BackupStatus {
  hasData: boolean;
  lastBackupAt: number | null;
  lastModifiedAt: number | null;
  daysSinceBackup: number | null;
  needsBackup: boolean;
}

export async function getBackupStatus(
  now = Date.now(),
  database: TravelDB = db,
): Promise<BackupStatus> {
  const [tripCount, accountCount, lastBackupRow, lastModifiedRow, firstDataRow] =
    await Promise.all([
      database.trips.count(),
      database.accounts.count(),
      database.meta.get(META_KEYS.LAST_BACKUP_AT),
      database.meta.get(META_KEYS.LAST_MODIFIED_AT),
      database.meta.get(META_KEYS.FIRST_DATA_AT),
    ]);

  const hasData = tripCount > 0 || accountCount > 0;
  const lastBackupAt = typeof lastBackupRow?.value === 'number' ? lastBackupRow.value : null;
  const lastModifiedAt = typeof lastModifiedRow?.value === 'number' ? lastModifiedRow.value : null;
  const firstDataAt = typeof firstDataRow?.value === 'number' ? firstDataRow.value : null;

  const daysSinceBackup =
    lastBackupAt !== null ? Math.max(0, Math.floor((now - lastBackupAt) / (24 * 60 * 60 * 1000))) : null;

  const hasChangesSinceBackup =
    lastBackupAt === null || (lastModifiedAt !== null && lastModifiedAt > lastBackupAt);

  const referenceTime = lastBackupAt ?? firstDataAt;
  const isOverdue = referenceTime !== null && now - referenceTime >= BACKUP_REMINDER_INTERVAL_MS;

  return {
    hasData,
    lastBackupAt,
    lastModifiedAt,
    daysSinceBackup,
    needsBackup: hasData && hasChangesSinceBackup && isOverdue,
  };
}
