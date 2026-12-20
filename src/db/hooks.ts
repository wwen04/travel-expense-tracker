import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import {
  computeTripLedger,
  type Account,
  type BalanceCheck,
  type DecimalString,
  type Expense,
  type ID,
  type Settlement,
  type Transfer,
  type Trip,
  type TripData,
  type TripLedger,
  type Wallet,
} from '@/domain';
import { db } from './db';
import {
  DEFAULT_MYR_RATE,
  getBackupStatus,
  getDefaultMyrRate,
  getThemePreference,
  getTripData,
  type BackupStatus,
  type ThemePreference,
} from './repo';

export function useTrips(): Trip[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.trips.toArray();
    return all.sort((a, b) => {
      const aDate = a.startDate ?? '';
      const bDate = b.startDate ?? '';
      if (aDate !== bDate) {
        return aDate < bDate ? 1 : -1;
      }
      return b.updatedAt - a.updatedAt;
    });
  }, []);
}

export function useAccounts(includeArchived = false): Account[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.accounts.orderBy('name').toArray();
    return includeArchived ? all : all.filter((a) => !a.archived);
  }, [includeArchived]);
}

export function useTripData(tripId: ID | undefined): {
  loading: boolean;
  data: TripData | undefined;
} {
  const result = useLiveQuery(async () => {
    if (!tripId) {
      return { found: false as const, data: undefined };
    }
    const data = await getTripData(tripId, db);
    return data ? { found: true as const, data } : { found: false as const, data: undefined };
  }, [tripId]);

  if (result === undefined) {
    return { loading: true, data: undefined };
  }
  return { loading: false, data: result.data };
}

export function useTripLedger(tripId: ID | undefined): {
  loading: boolean;
  data: TripData | undefined;
  ledger: TripLedger | undefined;
  accounts: Account[];
} {
  const { loading: tripLoading, data } = useTripData(tripId);
  const allAccounts = useAccounts(true);

  const ledger = useMemo(() => {
    if (!data || !allAccounts) {
      return undefined;
    }
    return computeTripLedger(data, allAccounts);
  }, [data, allAccounts]);

  return {
    loading: tripLoading || allAccounts === undefined,
    data,
    ledger,
    accounts: allAccounts ?? [],
  };
}

export interface BoardTripItem {
  trip: Trip;
  ledger: TripLedger;
}

export function useBoardTrips(): { loading: boolean; items: BoardTripItem[] } {
  const snapshot = useLiveQuery(async () => {
    const [trips, accounts, wallets, transfers, expenses, settlements, balanceChecks] =
      await Promise.all([
        db.trips.toArray(),
        db.accounts.toArray(),
        db.wallets.toArray(),
        db.transfers.toArray(),
        db.expenses.toArray(),
        db.settlements.toArray(),
        db.balanceChecks.toArray(),
      ]);
    return { trips, accounts, wallets, transfers, expenses, settlements, balanceChecks };
  }, []);

  const items = useMemo<BoardTripItem[]>(() => {
    if (!snapshot) {
      return [];
    }

    const groupByTrip = <T extends { tripId: ID }>(rows: T[]): Map<ID, T[]> => {
      const map = new Map<ID, T[]>();
      for (const row of rows) {
        const list = map.get(row.tripId) ?? [];
        list.push(row);
        map.set(row.tripId, list);
      }
      return map;
    };

    const walletsByTrip = groupByTrip<Wallet>(snapshot.wallets);
    const transfersByTrip = groupByTrip<Transfer>(snapshot.transfers);
    const expensesByTrip = groupByTrip<Expense>(snapshot.expenses);
    const settlementsByTrip = groupByTrip<Settlement>(snapshot.settlements);
    const checksByTrip = groupByTrip<BalanceCheck>(snapshot.balanceChecks);

    const sortedTrips = [...snapshot.trips].sort((a, b) => {
      const aDate = a.startDate ?? '';
      const bDate = b.startDate ?? '';
      if (aDate !== bDate) {
        return aDate < bDate ? 1 : -1;
      }
      return b.updatedAt - a.updatedAt;
    });

    return sortedTrips.map((trip) => {
      const data: TripData = {
        trip,
        wallets: walletsByTrip.get(trip.id) ?? [],
        transfers: transfersByTrip.get(trip.id) ?? [],
        expenses: expensesByTrip.get(trip.id) ?? [],
        settlements: settlementsByTrip.get(trip.id) ?? [],
        balanceChecks: checksByTrip.get(trip.id) ?? [],
      };
      return {
        trip,
        ledger: computeTripLedger(data, snapshot.accounts),
      };
    });
  }, [snapshot]);

  return {
    loading: snapshot === undefined,
    items,
  };
}

export function useBackupStatus(): BackupStatus | undefined {
  return useLiveQuery(() => getBackupStatus(Date.now(), db), []);
}

export function useDefaultMyrRate(): DecimalString {
  const rate = useLiveQuery(() => getDefaultMyrRate(db), []);
  return rate ?? DEFAULT_MYR_RATE;
}

export function useThemePreference(): ThemePreference {
  const pref = useLiveQuery(() => getThemePreference(db), []);
  return pref ?? 'system';
}
