import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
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
    <div className="rounded-2xl bg-warn-soft text-warn p-3.5 flex items-center justify-between gap-3 border border-warn/20">
      <div className="min-w-0">
        <div className="text-xs font-bold">Backup recommended</div>
        <div className="text-xs opacity-90">{subtitle}</div>
      </div>
      <Button
        size="sm"
        disabled={busy}
        onClick={() => void handleExport()}
        className="bg-warn text-white shrink-0 h-9 px-3"
      >
        <Share2 className="w-3.5 h-3.5" />
        Share JSON
      </Button>
    </div>
  );
}
