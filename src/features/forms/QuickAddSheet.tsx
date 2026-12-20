import { useEffect, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import type {
  Account,
  BalanceCheck,
  Expense,
  Settlement,
  Transfer,
  TripData,
  TripLedger,
} from '@/domain';
import { BalanceCheckForm } from './BalanceCheckForm';
import { ExpenseForm } from './ExpenseForm';
import { SettlementForm } from './SettlementForm';
import { TransferForm } from './TransferForm';

export type QuickAddTab = 'expense' | 'exchange' | 'check' | 'settlement';

export type QuickAddTarget =
  | { mode: 'new'; tab: QuickAddTab; walletId?: string }
  | { mode: 'edit-expense'; expense: Expense }
  | { mode: 'edit-transfer'; transfer: Transfer }
  | { mode: 'edit-check'; check: BalanceCheck }
  | { mode: 'edit-settlement'; settlement: Settlement };

interface QuickAddSheetProps {
  target: QuickAddTarget | null;
  onClose: () => void;
  tripData: TripData;
  accounts: Account[];
  ledger: TripLedger;
}

export function QuickAddSheet({
  target,
  onClose,
  tripData,
  accounts,
  ledger,
}: QuickAddSheetProps) {
  const [tab, setTab] = useState<QuickAddTab>('expense');

  useEffect(() => {
    if (target?.mode === 'new') {
      setTab(target.tab);
    }
  }, [target]);

  const isEditing = target !== null && target.mode !== 'new';

  const editTitle =
    target?.mode === 'edit-expense'
      ? 'Edit Expense'
      : target?.mode === 'edit-transfer'
        ? 'Edit Exchange / Transfer'
        : target?.mode === 'edit-check'
          ? 'Edit Balance Check'
          : target?.mode === 'edit-settlement'
            ? 'Edit Settlement'
            : undefined;

  const tabs: { id: QuickAddTab; label: string }[] = tripData.trip.isGroupTrip
    ? [
        { id: 'expense', label: 'Expense' },
        { id: 'exchange', label: 'Exchange' },
        { id: 'check', label: 'Check' },
        { id: 'settlement', label: 'Settle' },
      ]
    : [
        { id: 'expense', label: 'Expense' },
        { id: 'exchange', label: 'Exchange' },
        { id: 'check', label: 'Check' },
      ];

  return (
    <BottomSheet
      open={target !== null}
      onClose={onClose}
      title={isEditing ? editTitle : undefined}
      headerExtra={
        !isEditing ? (
          <div className="flex gap-1 p-1 rounded-xl bg-subtle text-xs font-semibold">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex-1 py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : undefined
      }
    >
      {target?.mode === 'edit-expense' && (
        <ExpenseForm
          key={target.expense.id}
          tripData={tripData}
          accounts={accounts}
          ledger={ledger}
          existing={target.expense}
          onDone={onClose}
        />
      )}
      {target?.mode === 'edit-transfer' && (
        <TransferForm
          key={target.transfer.id}
          tripData={tripData}
          accounts={accounts}
          existing={target.transfer}
          onDone={onClose}
        />
      )}
      {target?.mode === 'edit-check' && (
        <BalanceCheckForm
          key={target.check.id}
          tripData={tripData}
          existing={target.check}
          onDone={onClose}
        />
      )}
      {target?.mode === 'edit-settlement' && (
        <SettlementForm
          key={target.settlement.id}
          tripData={tripData}
          ledger={ledger}
          existing={target.settlement}
          onDone={onClose}
        />
      )}
      {target?.mode === 'new' && tab === 'expense' && (
        <ExpenseForm
          tripData={tripData}
          accounts={accounts}
          ledger={ledger}
          onDone={onClose}
          onSwitchToExchange={() => setTab('exchange')}
        />
      )}
      {target?.mode === 'new' && tab === 'exchange' && (
        <TransferForm tripData={tripData} accounts={accounts} onDone={onClose} />
      )}
      {target?.mode === 'new' && tab === 'check' && (
        <BalanceCheckForm
          tripData={tripData}
          initialWalletId={target.walletId}
          onDone={onClose}
          onSwitchToExchange={() => setTab('exchange')}
        />
      )}
      {target?.mode === 'new' && tab === 'settlement' && (
        <SettlementForm tripData={tripData} ledger={ledger} onDone={onClose} />
      )}
    </BottomSheet>
  );
}
