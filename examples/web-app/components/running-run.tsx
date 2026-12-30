'use client';

import { useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { useNow } from '@/lib/client/clock';
import { cancelRun } from '@/lib/client/run-tool';
import type { RunningTool } from '@/lib/client/store';
import { timeRunning } from '@/lib/format';

/** A run that continues on the server, with how long it has run and a Cancel button. */
export function RunningRun({ run, label = 'Still running on the IBM i' }: { run: RunningTool; label?: string }) {
  const now = useNow();
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string>();

  async function cancel() {
    setCancelling(true);
    setError(undefined);
    try {
      await cancelRun(run);
    } catch (reason) {
      setCancelling(false);
      setError(reason instanceof Error ? reason.message : 'The run could not be cancelled.');
    }
  }

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-sm border border-border bg-card px-3 py-2 text-sm">
      <Spinner />
      <span>
        {label}
        {now > 0 && <span className="text-muted-foreground tabular">, {timeRunning(run.startedAt, now)}</span>}
      </span>
      <span className="text-muted-foreground">You can leave this page and come back.</span>
      <span className="flex-1" />
      {error && <span className="text-destructive">{error}</span>}
      <button
        type="button"
        disabled={cancelling}
        onClick={() => void cancel()}
        className="rounded-sm border border-border px-3 py-1.5 hover:border-foreground disabled:opacity-50"
      >
        {cancelling ? 'Cancelling' : 'Cancel'}
      </button>
    </div>
  );
}
