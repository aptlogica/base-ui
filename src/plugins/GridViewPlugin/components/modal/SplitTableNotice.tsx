/**
 * The notice strip of the Split Table dialog. It is its own component (not the
 * import dialog's warning) so the split can word and style its notes on its own.
 */
import React from 'react';
import { ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';

interface SplitTableNoticeProps {
  notes: string[];
  expanded: boolean;
  onToggle: () => void;
  /** Shows the "values will be lost" tick. */
  requireAck: boolean;
  acked: boolean;
  onAck: (value: boolean) => void;
}

export const SplitTableNotice: React.FC<SplitTableNoticeProps> = ({ notes, expanded, onToggle, requireAck, acked, onAck }) => {
  const ack = requireAck && (
    <label className="mt-1.5 flex cursor-pointer items-center gap-2 font-semibold">
      <input type="checkbox" checked={acked} onChange={(e) => onAck(e.target.checked)} className="checkbox-primary-brand" />
      <span>I understand the values will be lost</span>
    </label>
  );
  if (notes.length === 0) return <div className="text-amber-800">{ack}</div>;
  return (
  <output className="block rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800" aria-label="Warnings" data-testid="split-notice">
    <div className="flex flex-wrap items-center gap-2">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="font-semibold">{notes.length} {notes.length === 1 ? 'item' : 'items'} will change</span>
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="ml-auto inline-flex items-center gap-1 font-semibold underline">
        {expanded ? 'Hide details' : 'View details'}
        {expanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
      </button>
    </div>
    {expanded && (
      <ul className="mt-1 max-h-24 list-disc overflow-y-auto pl-5">
        {notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
    )}
    {ack}
  </output>
  );
};
