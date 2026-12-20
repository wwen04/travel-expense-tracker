import { backupFileSchema, type BackupFile } from '@/domain';
import { db, SCHEMA_VERSION, type TravelDB } from './db';
import { META_KEYS } from './repo';

export class BackupValidationError extends Error {
  readonly details: string[];

  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'BackupValidationError';
    this.details = details;
  }
}

export async function buildBackupObject(database: TravelDB = db): Promise<BackupFile> {
  return database.transaction(
    'r',
    [
      database.trips,
      database.accounts,
      database.wallets,
      database.transfers,
      database.expenses,
      database.settlements,
      database.balanceChecks,
      database.meta,
    ],
    async () => {
      const [trips, accounts, wallets, transfers, expenses, settlements, balanceChecks, meta] =
        await Promise.all([
          database.trips.toArray(),
          database.accounts.toArray(),
          database.wallets.toArray(),
          database.transfers.toArray(),
          database.expenses.toArray(),
          database.settlements.toArray(),
          database.balanceChecks.toArray(),
          database.meta.toArray(),
        ]);

      return {
        app: 'travel-expense-tracker' as const,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        tables: {
          trips,
          accounts,
          wallets,
          transfers,
          expenses,
          settlements,
          balanceChecks,
          meta,
        },
      };
    },
  );
}

export function makeBackupFilename(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `travel-expense-backup-${yyyy}-${mm}-${dd}.json`;
}

export async function serializeBackup(
  database: TravelDB = db,
): Promise<{ json: string; filename: string; backup: BackupFile }> {
  const backup = await buildBackupObject(database);
  const json = JSON.stringify(backup, null, 2);
  return { json, filename: makeBackupFilename(), backup };
}

export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * Exports all IndexedDB data as a versioned JSON file.
 * Prefers Web Share API (Android Share Sheet -> Google Drive / Telegram) and falls back to file download.
 */
export async function shareOrDownloadBackup(database: TravelDB = db): Promise<ExportOutcome> {
  const { json, filename } = await serializeBackup(database);
  const blob = new Blob([json], { type: 'application/json' });
  const file = new File([blob], filename, { type: 'application/json' });

  let outcome: ExportOutcome = 'downloaded';

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: 'Travel Expense Tracker Backup',
        text: 'Backup JSON file for Travel Expense Tracker',
        files: [file],
      });
      outcome = 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to direct download if share fails for another reason
      triggerBrowserDownload(blob, filename);
      outcome = 'downloaded';
    }
  } else {
    triggerBrowserDownload(blob, filename);
    outcome = 'downloaded';
  }

  await database.meta.put({ key: META_KEYS.LAST_BACKUP_AT, value: Date.now() });
  return outcome;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function parseBackupJson(rawText: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new BackupValidationError('Invalid JSON file. Could not parse backup contents.');
  }

  const result = backupFileSchema.safeParse(parsed);
  if (!result.success) {
    const details = result.error.issues.slice(0, 5).map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    });
    throw new BackupValidationError('Backup file failed validation.', details);
  }

  if (result.data.schemaVersion > SCHEMA_VERSION) {
    throw new BackupValidationError(
      `Backup schema version (${result.data.schemaVersion}) is newer than this app supports (${SCHEMA_VERSION}).`,
    );
  }

  return result.data;
}

export async function importBackupData(
  backup: BackupFile,
  database: TravelDB = db,
): Promise<{ tripCount: number; expenseCount: number }> {
  const now = Date.now();

  await database.transaction(
    'rw',
    [
      database.trips,
      database.accounts,
      database.wallets,
      database.transfers,
      database.expenses,
      database.settlements,
      database.balanceChecks,
      database.meta,
    ],
    async () => {
      await Promise.all([
        database.trips.clear(),
        database.accounts.clear(),
        database.wallets.clear(),
        database.transfers.clear(),
        database.expenses.clear(),
        database.settlements.clear(),
        database.balanceChecks.clear(),
        database.meta.clear(),
      ]);

      const { tables } = backup;
      await Promise.all([
        tables.trips.length > 0 ? database.trips.bulkPut(tables.trips) : Promise.resolve(),
        tables.accounts.length > 0 ? database.accounts.bulkPut(tables.accounts) : Promise.resolve(),
        tables.wallets.length > 0 ? database.wallets.bulkPut(tables.wallets) : Promise.resolve(),
        tables.transfers.length > 0
          ? database.transfers.bulkPut(tables.transfers)
          : Promise.resolve(),
        tables.expenses.length > 0 ? database.expenses.bulkPut(tables.expenses) : Promise.resolve(),
        tables.settlements.length > 0
          ? database.settlements.bulkPut(tables.settlements)
          : Promise.resolve(),
        tables.balanceChecks.length > 0
          ? database.balanceChecks.bulkPut(tables.balanceChecks)
          : Promise.resolve(),
        tables.meta && tables.meta.length > 0
          ? database.meta.bulkPut(tables.meta.map((m) => ({ key: m.key, value: m.value })))
          : Promise.resolve(),
      ]);

      await database.meta.put({ key: META_KEYS.LAST_BACKUP_AT, value: now });
      await database.meta.put({ key: META_KEYS.LAST_MODIFIED_AT, value: now });
    },
  );

  return {
    tripCount: backup.tables.trips.length,
    expenseCount: backup.tables.expenses.length,
  };
}

export async function importBackupFile(
  file: File,
  database: TravelDB = db,
): Promise<{ tripCount: number; expenseCount: number }> {
  const text = await file.text();
  const backup = parseBackupJson(text);
  return importBackupData(backup, database);
}
