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
  Wallet,
} from '@/domain';
import { BalanceCheckForm } from './BalanceCheckForm';
import { ExpenseForm } from './ExpenseForm';
import { SettlementForm } from './SettlementForm';
import { TransferForm } from './TransferForm';
import { WalletForm } from './WalletForm';

export type QuickAddTab = 'expense' | 'exchange' | 'check' | 'settlement';

export type QuickAddTarget =
  | {
      mode: 'new';
      tab: QuickAddTab;
      walletId?: string;
      transferType?: 'fund' | 'convertBack';
      prefillExpected?: boolean;
    }
  | { mode: 'new-wallet' }
  | { mode: 'edit-wallet'; wallet: Wallet }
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
  const [inlineWalletReturnTab, setInlineWalletReturnTab] = useState<QuickAddTab | null>(null);
  const [lastCreatedWalletId, setLastCreatedWalletId] = useState<string | undefined>(undefined);

  useEffect(() => {
    setInlineWalletReturnTab(null);
    setLastCreatedWalletId(undefined);
    if (target?.mode === 'new') {
      setTab(target.tab);
    }
  }, [target]);

  const isStandaloneWallet = target?.mode === 'new-wallet' || target?.mode === 'edit-wallet';
  const isShowingWalletForm = isStandaloneWallet || inlineWalletReturnTab !== null;
  const isEditing =
    target !== null && target.mode !== 'new' && target.mode !== 'new-wallet';

  const sheetTitle =
    inlineWalletReturnTab !== null || target?.mode === 'new-wallet'
      ? 'New Wallet'
      : target?.mode === 'edit-wallet'
        ? 'Edit Wallet'
        : target?.mode === 'edit-expense'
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

  function handleWalletDone(saved?: Wallet) {
    if (inlineWalletReturnTab) {
      const nextTab = inlineWalletReturnTab;
      setInlineWalletReturnTab(null);
      if (saved) {
        setLastCreatedWalletId(saved.id);
      }
      setTab(nextTab);
      return;
    }
    onClose();
  }

  return (
    <BottomSheet
      open={target !== null}
      onClose={onClose}
      title={isEditing || isShowingWalletForm ? sheetTitle : undefined}
      headerExtra={
        !isEditing && !isShowingWalletForm ? (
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
      {isShowingWalletForm && (
        <WalletForm
          key={target?.mode === 'edit-wallet' ? target.wallet.id : 'new-wallet'}
          tripData={tripData}
          existing={target?.mode === 'edit-wallet' ? target.wallet : undefined}
          onDone={handleWalletDone}
        />
      )}

      {!isShowingWalletForm && target?.mode === 'edit-expense' && (
        <ExpenseForm
          key={target.expense.id}
          tripData={tripData}
          accounts={accounts}
          ledger={ledger}
          existing={target.expense}
          onDone={onClose}
        />
      )}
      {!isShowingWalletForm && target?.mode === 'edit-transfer' && (
        <TransferForm
          key={target.transfer.id}
          tripData={tripData}
          accounts={accounts}
          existing={target.transfer}
          onDone={onClose}
        />
      )}
      {!isShowingWalletForm && target?.mode === 'edit-check' && (
        <BalanceCheckForm
          key={target.check.id}
          tripData={tripData}
          existing={target.check}
          onDone={onClose}
        />
      )}
      {!isShowingWalletForm && target?.mode === 'edit-settlement' && (
        <SettlementForm
          key={target.settlement.id}
          tripData={tripData}
          ledger={ledger}
          existing={target.settlement}
          onDone={onClose}
        />
      )}

      {!isShowingWalletForm && target?.mode === 'new' && tab === 'expense' && (
        <ExpenseForm
          tripData={tripData}
          accounts={accounts}
          ledger={ledger}
          onDone={onClose}
          onCreateWallet={() => setInlineWalletReturnTab('expense')}
        />
      )}
      {!isShowingWalletForm && target?.mode === 'new' && tab === 'exchange' && (
        <TransferForm
          key={`ex-${lastCreatedWalletId ?? target.walletId ?? 'default'}-${target.transferType ?? 'fund'}`}
          tripData={tripData}
          accounts={accounts}
          initialWalletId={lastCreatedWalletId ?? target.walletId}
          initialType={target.transferType}
          onCreateWallet={() => setInlineWalletReturnTab('exchange')}
          onDone={onClose}
        />
      )}
      {!isShowingWalletForm && target?.mode === 'new' && tab === 'check' && (
        <BalanceCheckForm
          key={`chk-${lastCreatedWalletId ?? target.walletId ?? 'default'}-${target.prefillExpected ? 'pre' : 'blank'}`}
          tripData={tripData}
          initialWalletId={lastCreatedWalletId ?? target.walletId}
          prefillExpected={target.prefillExpected}
          onDone={onClose}
          onCreateWallet={() => setInlineWalletReturnTab('check')}
        />
      )}
      {!isShowingWalletForm && target?.mode === 'new' && tab === 'settlement' && (
        <SettlementForm tripData={tripData} ledger={ledger} onDone={onClose} />
      )}
    </BottomSheet>
  );
}
