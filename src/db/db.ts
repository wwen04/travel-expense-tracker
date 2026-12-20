import Dexie, { type Table } from 'dexie';
import type {
  Account,
  BalanceCheck,
  Expense,
  ID,
  Settlement,
  Transfer,
  Trip,
  Wallet,
} from '@/domain';

export const SCHEMA_VERSION = 1;

export interface MetaRow {
  key: string;
  value: unknown;
}

export class TravelDB extends Dexie {
  trips!: Table<Trip, ID>;
  accounts!: Table<Account, ID>;
  wallets!: Table<Wallet, ID>;
  transfers!: Table<Transfer, ID>;
  expenses!: Table<Expense, ID>;
  settlements!: Table<Settlement, ID>;
  balanceChecks!: Table<BalanceCheck, ID>;
  meta!: Table<MetaRow, string>;

  constructor(name = 'travel-expense-tracker') {
    super(name);
    this.version(SCHEMA_VERSION).stores({
      trips: 'id, startDate, endDate, updatedAt',
      accounts: 'id, name',
      wallets: 'id, tripId',
      transfers: 'id, tripId, walletId, date',
      expenses: 'id, tripId, date, category, [tripId+date]',
      settlements: 'id, tripId, date',
      balanceChecks: 'id, tripId, walletId, date',
      meta: 'key',
    });
  }
}

export const db = new TravelDB();
