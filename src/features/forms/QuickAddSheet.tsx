import { useEffect, useState, type CSSProperties } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SlidingSegmented } from '@/components/ui/MotionPrimitives';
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
import type { TripPalette } from '@/lib/palettes';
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
  palette: TripPalette;
}

export function QuickAddSheet({
  target,
  onClose,
  tripData,
  accounts,
  ledger,
  palette,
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

  const tabs: { value: QuickAddTab; label: string }[] = tripData.trip.isGroupTrip
    ? [
        { value: 'expense', label: 'Expense' },
        { value: 'exchange', label: 'Exchange' },
        { value: 'check', label: 'Check' },
        { value: 'settlement', label: 'Settle' },
      ]
    : [
        { value: 'expense', label: 'Expense' },
        { value: 'exchange', label: 'Exchange' },
        { value: 'check', label: 'Check' },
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

  const sheetThemeVars = {
    '--brand': palette.accent,
    '--brand-fg': '#ffffff',
    '--brand-soft': palette.accentSoft,
    '--trip-gradient': palette.badgeBg,
  } as CSSProperties;

  return (
    <BottomSheet
      open={target !== null}
      onClose={onClose}
      title={isEditing || isShowingWalletForm ? sheetTitle : undefined}
      panelStyle={sheetThemeVars}
      headerExtra={
        !isEditing && !isShowingWalletForm ? (
          <SlidingSegmented<QuickAddTab>
            layoutId="quick-add-tabs"
            fit="auto"
            value={tab}
            onChange={setTab}
            options={tabs}
            buttonClassName="py-1.5 px-2 text-[11px]"
            pillClassName="shadow-xs"
            pillStyle={{ background: palette.badgeBg }}
            activeTextClassName="text-white"
          />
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
        <SettlementForm
          key={tripData.settlements[0]?.id ?? 'new-settlement'}
          tripData={tripData}
          ledger={ledger}
          existing={tripData.settlements[0]}
          onDone={onClose}
        />
      )}
    </BottomSheet>
  );
}
