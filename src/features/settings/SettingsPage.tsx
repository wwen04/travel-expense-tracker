import {
  Archive,
  ArrowLeft,
  CreditCard,
  Landmark,
  Monitor,
  Moon,
  Plus,
  Share2,
  Sun,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import {
  archiveAccount,
  BackupValidationError,
  deleteAccount,
  getStoragePersistence,
  importBackupData,
  parseBackupJson,
  saveAccount,
  setDefaultMyrRate,
  setThemePreference,
  shareOrDownloadBackup,
  useAccounts,
  useBackupStatus,
  useDefaultMyrRate,
  useThemePreference,
  type ThemePreference,
} from '@/db';
import { parsePositiveDecimal, type Account, type BackupFile, type HomeCurrency } from '@/domain';

export function SettingsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const accounts = useAccounts(true);
  const backupStatus = useBackupStatus();
  const savedMyrRate = useDefaultMyrRate();
  const theme = useThemePreference();

  const [myrInput, setMyrInput] = useState(savedMyrRate);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [exporting, setExporting] = useState(false);

  // Account editor sheet state
  const [acctSheetOpen, setAcctSheetOpen] = useState(false);
  const [editingAcct, setEditingAcct] = useState<Account | null>(null);
  const [acctName, setAcctName] = useState('');
  const [acctKind, setAcctKind] = useState<Account['kind']>('card');
  const [acctCurrency, setAcctCurrency] = useState<HomeCurrency>('SGD');
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);

  // Backup import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupFile | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    setMyrInput(savedMyrRate);
  }, [savedMyrRate]);

  useEffect(() => {
    void getStoragePersistence().then((res) => setPersisted(res.supported ? res.persisted : null));
  }, []);

  async function handleSaveMyrRate() {
    const parsed = parsePositiveDecimal(myrInput);
    if (!parsed) {
      showToast('Enter a positive rate like 3.30', 'error');
      return;
    }
    await setDefaultMyrRate(myrInput.trim());
    showToast('Default MYR rate saved', 'success');
  }

  function openNewAccount() {
    setEditingAcct(null);
    setAcctName('');
    setAcctKind('card');
    setAcctCurrency('SGD');
    setAcctSheetOpen(true);
  }

  function openEditAccount(acct: Account) {
    setEditingAcct(acct);
    setAcctName(acct.name);
    setAcctKind(acct.kind);
    setAcctCurrency(acct.billingCurrency);
    setAcctSheetOpen(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = acctName.trim();
    if (!trimmed) {
      showToast('Account name is required', 'error');
      return;
    }
    await saveAccount({
      id: editingAcct?.id,
      createdAt: editingAcct?.createdAt,
      archived: editingAcct?.archived,
      name: trimmed,
      kind: acctKind,
      billingCurrency: acctCurrency,
    });
    setAcctSheetOpen(false);
    showToast(editingAcct ? 'Account updated' : 'Account added', 'success');
  }

  async function handleExport() {
    setExporting(true);
    try {
      const outcome = await shareOrDownloadBackup();
      if (outcome === 'shared') {
        showToast('Backup shared', 'success');
      } else if (outcome === 'downloaded') {
        showToast('Backup JSON downloaded', 'success');
      }
    } catch {
      showToast('Export failed', 'error');
    } finally {
      setExporting(false);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setPendingBackup(parsed);
    } catch (err) {
      if (err instanceof BackupValidationError) {
        const detail = err.details.length > 0 ? ` (${err.details.join('; ')})` : '';
        setImportError(`${err.message}${detail}`);
      } else {
        setImportError('Could not read the selected file.');
      }
    }
  }

  async function handleConfirmImport() {
    if (!pendingBackup) return;
    const summary = await importBackupData(pendingBackup);
    setPendingBackup(null);
    showToast(
      `Restored ${summary.tripCount} trip(s) and ${summary.expenseCount} expense(s)`,
      'success',
    );
  }

  const lastBackupLabel = backupStatus?.lastBackupAt
    ? new Date(backupStatus.lastBackupAt).toLocaleString()
    : 'Never';

  const activeAccounts = (accounts ?? []).filter((a) => !a.archived);
  const archivedAccounts = (accounts ?? []).filter((a) => a.archived);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Trips
          </button>
          <h1 className="text-base font-bold">Settings &amp; Backup</h1>
          <span className="w-14" />
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-5 space-y-5 pb-12">
        {/* Backup & Restore */}
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Local Data &amp; Backup</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                All data stays on this device. Export a JSON backup to Google Drive or Telegram.
              </p>
            </div>
            {persisted !== null && (
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                  persisted ? 'bg-owed-soft text-owed' : 'bg-subtle text-muted-foreground'
                }`}
              >
                {persisted ? 'Persistent ✓' : 'Standard'}
              </span>
            )}
          </div>

          <div className="rounded-xl bg-subtle px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Last backup</span>
            <span className="font-money font-semibold">{lastBackupLabel}</span>
          </div>

          {importError && (
            <div className="rounded-xl bg-owe-soft text-owe p-3 text-xs font-medium">
              {importError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <Button disabled={exporting} onClick={() => void handleExport()}>
              <Share2 className="w-4 h-4" />
              {exporting ? 'Preparing...' : 'Share / Export'}
            </Button>
            <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload className="w-4 h-4" />
              Import JSON
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleFileSelected(e)}
            />
          </div>
        </section>

        {/* Default MYR -> SGD Rate */}
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold">Default MYR → SGD Rate</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Prefilled on every new trip as 1 SGD = X MYR. Editable per trip or per transaction.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center rounded-xl bg-subtle px-3 h-11 gap-2">
              <span className="text-xs text-muted-foreground shrink-0">1 SGD =</span>
              <input
                type="text"
                inputMode="decimal"
                value={myrInput}
                onChange={(e) => setMyrInput(e.target.value)}
                aria-label="Default MYR rate"
                className="w-full bg-transparent font-money text-sm font-bold outline-none"
              />
              <span className="text-xs font-semibold text-muted-foreground">MYR</span>
            </div>
            <Button size="md" onClick={() => void handleSaveMyrRate()}>
              Save
            </Button>
          </div>
        </section>

        {/* Billing Accounts (Cards / Banks) */}
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Accounts (Cards &amp; Banks)</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Used for direct SGD/MYR bookings and foreign card taps.
              </p>
            </div>
            <Button variant="soft" size="sm" onClick={openNewAccount}>
              <Plus className="w-3.5 h-3.5" />
              Add
            </Button>
          </div>

          {activeAccounts.length === 0 ? (
            <div className="rounded-xl bg-subtle p-4 text-center text-xs text-muted-foreground">
              No accounts yet. Add your cards (e.g. DBS Altitude SGD, Maybank Visa MYR).
            </div>
          ) : (
            <div className="space-y-2">
              {activeAccounts.map((acct) => (
                <div
                  key={acct.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-subtle"
                >
                  <button
                    type="button"
                    onClick={() => openEditAccount(acct)}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-primary shrink-0">
                      {acct.kind === 'bank' ? (
                        <Landmark className="w-4 h-4" />
                      ) : acct.kind === 'card' ? (
                        <CreditCard className="w-4 h-4" />
                      ) : (
                        <Wallet className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{acct.name}</div>
                      <div className="text-xs text-muted-foreground font-money">
                        Bills in {acct.billingCurrency}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void archiveAccount(acct.id, true)}
                      title="Archive account"
                      className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface cursor-pointer"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(acct)}
                      title="Delete account"
                      className="p-2 rounded-lg text-muted-foreground hover:text-owe hover:bg-surface cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {archivedAccounts.length > 0 && (
            <div className="pt-2 border-t border-border space-y-2">
              <div className="text-xs font-semibold text-muted-foreground">Archived</div>
              {archivedAccounts.map((acct) => (
                <div
                  key={acct.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-subtle/60 text-xs opacity-75"
                >
                  <span>
                    {acct.name} ({acct.billingCurrency})
                  </span>
                  <button
                    type="button"
                    onClick={() => void archiveAccount(acct.id, false)}
                    className="font-semibold text-primary cursor-pointer"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Appearance / Theme */}
        <section className="rounded-2xl bg-surface border border-border p-4 space-y-3">
          <h2 className="text-sm font-bold">Appearance</h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'system', label: 'System', Icon: Monitor },
                { value: 'light', label: 'Light', Icon: Sun },
                { value: 'dark', label: 'Dark', Icon: Moon },
              ] as { value: ThemePreference; label: string; Icon: typeof Sun }[]
            ).map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => void setThemePreference(value)}
                className={`h-11 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  theme === value
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-subtle text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Add / Edit Account Sheet */}
      <BottomSheet
        open={acctSheetOpen}
        onClose={() => setAcctSheetOpen(false)}
        title={editingAcct ? 'Edit Account' : 'Add Account'}
      >
        <form onSubmit={(e) => void handleSaveAccount(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Account Name</label>
            <input
              type="text"
              required
              placeholder="e.g. DBS Altitude, Maybank Visa"
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-subtle text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Type</label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-subtle text-xs font-semibold">
                {(['card', 'bank', 'other'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAcctKind(k)}
                    className={`py-2 rounded-lg capitalize cursor-pointer ${
                      acctKind === k ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Billing Currency</label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle text-xs font-semibold">
                {(['SGD', 'MYR'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setAcctCurrency(cur)}
                    className={`py-2 rounded-lg font-money cursor-pointer ${
                      acctCurrency === cur
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full">
            {editingAcct ? 'Save Changes' : 'Add Account'}
          </Button>
        </form>
      </BottomSheet>

      {/* Confirm Delete Account */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete account?"
        description={`Delete "${deleteTarget?.name ?? ''}"? Past expenses linked to it will show a missing-account warning. Consider archiving instead if it has past entries.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          void deleteAccount(id).then(() => showToast('Account deleted'));
        }}
      />

      {/* Confirm Overwrite on Backup Import */}
      <ConfirmDialog
        open={pendingBackup !== null}
        title="Restore from backup?"
        description={`This will replace all current trips and accounts on this device with ${pendingBackup?.tables.trips.length ?? 0} trip(s) and ${pendingBackup?.tables.expenses.length ?? 0} expense(s) from the backup file.`}
        confirmLabel="Replace & Restore"
        danger
        onCancel={() => setPendingBackup(null)}
        onConfirm={() => void handleConfirmImport()}
      />
    </div>
  );
}
