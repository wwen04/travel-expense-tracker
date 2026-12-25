import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { shareOrDownloadBackup, useBackupStatus } from '@/db';

export function BackupReminder() {
  const status = useBackupStatus();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  if (!status?.needsBackup) {
    return null;
  }

  const subtitle =
    status.daysSinceBackup !== null
      ? `Last saved ${status.daysSinceBackup} day${status.daysSinceBackup === 1 ? '' : 's'} ago`
      : 'No backup saved yet';

  async function handleExport() {
    setBusy(true);
    try {
      const outcome = await shareOrDownloadBackup();
      if (outcome === 'shared') {
        showToast('Backup shared', 'success');
      } else if (outcome === 'downloaded') {
        showToast('Backup JSON downloaded', 'success');
      }
    } catch {
      showToast('Failed to export backup', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="meridian-spotlight rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-xs font-bold truncate">Backup recommended</div>
          <div className="text-[11px] opacity-75 truncate">{subtitle}</div>
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleExport()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/20 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
      >
        <Share2 className="w-3.5 h-3.5" />
        {busy ? 'Sharing…' : 'Share'}
      </button>
    </div>
  );
}
