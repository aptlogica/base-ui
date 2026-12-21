// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Trash2 } from 'lucide-react';
import { isActiveJob, type TransferJob } from '../../service/baseJobsService';
import { JobRow, type JobRowActions } from './JobRow';
import { matchesTab, type JobTab } from './jobsFormat';

interface JobsPanelProps extends JobRowActions {
  workspaceName?: string;
  jobs: TransferJob[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  /** Removes several finished jobs at once (Clear all); the promise ends when the server has answered for all of them */
  onClearAll?: (jobs: TransferJob[]) => Promise<void>;
}

const TABS: { id: JobTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'completed', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
];

/** "23 completed, 10 failed": the finished jobs Clear all would remove, by state, leaving out a state that has none */
const clearCounts = (finished: TransferJob[]): string => {
  const completed = finished.filter((job) => job.status === 'completed').length;
  const failed = finished.filter((job) => job.status === 'failed').length;
  return [completed > 0 && `${completed} completed`, failed > 0 && `${failed} failed`].filter(Boolean).join(', ');
};

interface ClearAllConfirmProps {
  finished: TransferJob[];
  clearing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Marks the Clear all question, which is outside the panel in the page: a click in it does not close the panel */
export const JOBS_CONFIRM_ATTR = 'data-jobs-confirm';

/**
 * The question Clear all asks before it removes anything: a dialog over the whole page, which is dimmed behind it, in the look
 * of the delete-confirm dialog. A click on the dimmed page is Cancel.
 */
const ClearAllConfirm: React.FC<ClearAllConfirmProps> = ({ finished, clearing, onCancel, onConfirm }) => {
  const count = finished.length;
  const counts = clearCounts(finished);
  // an export's file is deleted with its job, so the question says so when there is one
  const files = finished.some((job) => job.type === 'export') ? ' and their export files' : '';
  // Escape cancels the question only; the panel stays open. It is caught before the panel's own Escape (which closes the
  // panel) and goes no further.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (!clearing) onCancel();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [clearing, onCancel]);
  return createPortal(
    // above the Jobs panel (z-60)
    <div className="bg-modal-backdrop z-[70]!" data-jobs-confirm="">
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 cursor-default" onClick={() => { if (!clearing) onCancel(); }} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="clear-all-jobs-title"
        aria-describedby="clear-all-jobs-message"
        className="relative w-full max-w-[400px] bg-card rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2 px-4 py-3.5 border-b">
          <Trash2 size={18} className="text-(--color-error-600) shrink-0" />
          <h3 id="clear-all-jobs-title" className="text-base font-semibold text-primary">Clear all jobs?</h3>
        </div>
        <p id="clear-all-jobs-message" className="p-4 text-sm text-gray-700 leading-relaxed">
          Remove {count} finished {count === 1 ? 'job' : 'jobs'}{counts ? ` (${counts})` : ''}{files}? Running jobs stay. This cannot be undone.
        </p>
        <div className="flex gap-2 px-4 py-3.5 border-t">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            disabled={clearing}
            className="flex-1 py-2 rounded-xl border bg-card hover:bg-gray-50 text-sm text-gray-700 cursor-pointer disabled:opacity-50 disabled:cursor-default"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={clearing}
            className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-sm text-white font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-default"
          >
            {clearing ? 'Clearing…' : 'Clear all'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

// the selected tab is green, except Failed, which is red
const selectedTone = (id: JobTab, selected: boolean) => {
  if (!selected) return 'bg-gray-100 text-gray-600 hover:bg-gray-200';
  return id === 'failed' ? 'bg-red-100 text-red-800 font-semibold' : 'bg-green-100 text-green-800 font-semibold';
};

/** The content of the Jobs popover: the exports and imports of the workspace, with tabs, newest first */
export const JobsPanel: React.FC<JobsPanelProps> = ({ workspaceName, jobs, loading, error, onRetry, onClearAll, ...actions }) => {
  const [tab, setTab] = useState<JobTab>('all');
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const counts = useMemo(() => {
    const out: Record<JobTab, number> = { all: jobs.length, running: 0, completed: 0, failed: 0 };
    for (const job of jobs) {
      for (const id of ['running', 'completed', 'failed'] as const) if (matchesTab(job, id)) out[id]++;
    }
    return out;
  }, [jobs]);
  const shown = useMemo(() => jobs.filter((job) => matchesTab(job, tab)), [jobs, tab]);
  // Clear all removes the completed and failed jobs of the list shown, after the user confirms; running and queued jobs stay
  const finished = useMemo(() => shown.filter((job) => !isActiveJob(job)), [shown]);
  const clearAll = async () => {
    if (!onClearAll || finished.length === 0) return;
    setClearing(true);
    try {
      await onClearAll(finished);
    } finally {
      setClearing(false);
      setConfirming(false);
    }
  };
  const now = Date.now();

  return (
    <div className="flex flex-col min-h-0">
      <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
        <h2 className="text-sm font-semibold text-primary truncate">Background Jobs{workspaceName ? ` · ${workspaceName}` : ''}</h2>
        {onClearAll && finished.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={confirming}
            title="Remove all completed and failed jobs"
            className="text-xs font-medium text-gray-600 hover:text-gray-900 hover:underline shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-default"
          >
            Clear all
          </button>
        )}
      </div>

      <div className="flex gap-1.5 px-4 py-2.5 border-b shrink-0" role="tablist" aria-label="Filter jobs">
        {TABS.map((t) => {
          const count = counts[t.id];
          const selected = tab === t.id;
          // the count shows only when there is something: green for the selected tab, running and completed jobs, red for failed ones
          let pill = 'bg-gray-300 text-gray-800';
          if (t.id === 'failed' && (selected || count > 0)) pill = 'bg-red-600 text-white';
          else if (selected || ((t.id === 'running' || t.id === 'completed') && count > 0)) pill = 'bg-green-600 text-white';
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={count > 0 ? `${t.label} ${count}` : t.label}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg cursor-pointer ${selectedTone(t.id, selected)}`}
            >
              {t.label}
              {count > 0 && (
                <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${pill}`} data-testid={`jobs-tab-count-${t.id}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="overflow-y-auto min-h-0">
        {error && (
          <div className="px-4 py-3 text-sm text-red-600 flex items-center justify-between gap-3" role="alert">
            <span>{error}</span>
            <button type="button" onClick={onRetry} className="text-xs font-medium text-green-700 hover:underline shrink-0">Try again</button>
          </div>
        )}
        {loading && jobs.length === 0 && !error && (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-secondary">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading jobs…
          </div>
        )}
        {!loading && !error && shown.length === 0 && (
          <p className="px-4 py-8 text-sm text-center text-secondary">
            {jobs.length === 0 ? 'No jobs in this workspace yet.' : 'No jobs here.'}
          </p>
        )}
        {shown.length > 0 && (
          <ul aria-label="Jobs">
            {shown.map((job) => <JobRow key={job.id} job={job} now={now} {...actions} />)}
          </ul>
        )}
      </div>

      <div className="px-4 py-2 border-t text-xs text-secondary bg-gray-50 shrink-0">Finished jobs are removed after a while.</div>

      {confirming && finished.length > 0 && (
        <ClearAllConfirm finished={finished} clearing={clearing} onCancel={() => setConfirming(false)} onConfirm={() => void clearAll()} />
      )}
    </div>
  );
};
