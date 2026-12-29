// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useState } from 'react';
import { developerService } from '../../service/developerService';
import { usePeopleStore } from '../../stores/peopleStore';
import { APP_USER_MARK } from '../../utils/people';
import { User } from '../common/Fields/User';
import { useToast } from '../common/Toast';

interface RecordOwnerModalProps {
  baseId: string;
  tableId: string;
  rowKey: string;
  onClose: () => void;
}

/** Shows and changes the app user who owns a record: the one an "Own" rule gives the record to */
const RecordOwnerModal: React.FC<RecordOwnerModalProps> = ({ baseId, tableId, rowKey, onClose }) => {
  const toast = useToast();
  const [saved, setSaved] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'saving' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    developerService
      .getRecordOwner(baseId, tableId, rowKey)
      .then(({ owner: found }) => {
        if (!current) return;
        if (found?.name) usePeopleStore.getState().remember(baseId, [found]);
        setSaved(found?.ref ?? null);
        setOwner(found?.ref ?? null);
        setState('ready');
      })
      .catch((err: Error) => {
        if (!current) return;
        setError(err.message);
        setState('failed');
      });
    return () => {
      current = false;
    };
  }, [baseId, tableId, rowKey]);

  const save = async () => {
    setState('saving');
    setError(null);
    try {
      await developerService.setRecordOwner(baseId, tableId, [rowKey], owner ? owner.replace(APP_USER_MARK, '') : null);
      toast.success(owner ? 'Owner saved' : 'The record has no owner now');
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setState('ready');
    }
  };

  return (
    <div className="bg-modal-backdrop">
      <button type="button" aria-label="Close modal" className="absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Record owner" className="bg-modal w-full max-w-md! p-0! flex flex-col relative overflow-hidden">
        <div className="p-4 border-b shrink-0 text-lg font-semibold text-(--text-color-tertiary-heading)">Record owner</div>
        <div className="p-4 flex flex-col gap-3">
          <p className="text-sm text-(--text-color-tertiary)">
            The app user this record belongs to. Under an &ldquo;Own&rdquo; rule, a user reaches only the records they own.
          </p>
          {state === 'loading' && <output className="text-sm text-gray-500">Loading owner...</output>}
          {(state === 'ready' || state === 'saving') && (
            <User
              value={owner}
              onChange={(v) => setOwner(typeof v === 'string' ? v : null)}
              config={{ userSource: 'app' }}
              placeholder="No owner. Select an app user..."
              disabled={state === 'saving'}
              isBorder
            />
          )}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
        <div className="flex justify-between gap-2 p-4 border-t shrink-0">
          <button type="button" className="px-16 py-2 rounded-xl border bg-card hover:bg-gray-50 transition-all text-gray-700" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="px-16 py-2 rounded-xl btn-primary text-white font-semibold hover:opacity-90 transition-all disabled:opacity-50"
            disabled={state !== 'ready' || owner === saved}
            onClick={() => void save()}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default RecordOwnerModal;
