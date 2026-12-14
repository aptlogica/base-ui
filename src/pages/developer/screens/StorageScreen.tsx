// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FolderOpen, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import DeleteConfirmModal from '../../../components/modals/DeleteConfirmModal';
import { useStorageMutations, useStorageSettings } from '../../../hooks/useDeveloper';
import type { AppAuthStatus, StorageSettings, UpdateStorageRequest } from '../../../types/developer';
import { Badge, Button, Card, CopyButton, ErrorNote, Field, Loading, Screen, SettingRow, Toggle, formatDate, inputClass } from './ui';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || window.location.origin;
const FOLDER_NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/;

// Developer › Storage API: let apps upload and download files in folders, each folder with its own rules
const StorageScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const { data, isLoading, error, refetch } = useStorageSettings(baseId);
  const m = useStorageMutations(baseId);
  const toast = useToast();
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [draft, setDraft] = useState<StorageSettings | null>(null);
  const [newFolder, setNewFolder] = useState('');
  const [newType, setNewType] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  // A folder change refreshes the data: keep unsaved settings, take the new folder list
  useEffect(() => {
    if (data) setDraft((d) => (d ? { ...d, folders: data.folders } : structuredClone(data)));
  }, [data]);

  const patch = ((): UpdateStorageRequest | undefined => {
    if (!data || !draft) return undefined;
    const p: UpdateStorageRequest = {};
    (['enabled', 'allow_upload', 'allow_download', 'allow_delete', 'max_file_mb'] as const).forEach((k) => {
      if (draft[k] !== data[k]) (p as Record<string, unknown>)[k] = draft[k];
    });
    if (JSON.stringify(draft.allowed_types) !== JSON.stringify(data.allowed_types)) p.allowed_types = draft.allowed_types;
    return Object.keys(p).length ? p : undefined;
  })();

  const set = <K extends keyof StorageSettings>(k: K, v: StorageSettings[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const folderError = newFolder && !FOLDER_NAME.test(newFolder) ? 'Lower-case letters, digits, - and _, up to 40.' : undefined;

  const addFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolder || folderError) return;
    m.addFolder.mutate(newFolder, {
      onSuccess: () => {
        toast.success(`Folder ${newFolder}/ added. Set who may use it on Roles & rules.`);
        setNewFolder('');
      },
      onError: (err) => toast.error((err as Error).message),
    });
  };

  const addType = () => {
    const t = newType.trim().toLowerCase();
    if (!t || !draft || draft.allowed_types.includes(t)) return;
    set('allowed_types', [...draft.allowed_types, t]);
    setNewType('');
  };

  const basePath = `${API_BASE_URL}${status.api.base_path ?? ''}`;

  return (
    <Screen title="Storage API" intro={`Let your apps upload and download files in ${status.base_title}, folder by folder.`}>
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading || !draft ? (
        !error && <Loading />
      ) : (
        <>
          <Card>
            <SettingRow label="Storage API" hint="Off: every file request answers 404. Files already stored are kept.">
              <Toggle label="Storage API" checked={draft.enabled} onChange={(v) => set('enabled', v)} />
            </SettingRow>
          </Card>

          <Card title="What apps may do" intro="Applies on top of each folder’s rules. Secret keys may always do all of it.">
            <SettingRow label="Upload files">
              <Toggle label="Upload files" disabled={!draft.enabled} checked={draft.allow_upload} onChange={(v) => set('allow_upload', v)} />
            </SettingRow>
            <SettingRow label="Download files">
              <Toggle label="Download files" disabled={!draft.enabled} checked={draft.allow_download} onChange={(v) => set('allow_download', v)} />
            </SettingRow>
            <SettingRow label="Delete files">
              <Toggle label="Delete files" disabled={!draft.enabled} checked={draft.allow_delete} onChange={(v) => set('allow_delete', v)} />
            </SettingRow>
            <SettingRow label="Largest file">
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  aria-label="Largest file in MB"
                  min={1}
                  max={1024}
                  disabled={!draft.enabled}
                  className={`${inputClass} w-20!`}
                  value={draft.max_file_mb}
                  onChange={(e) => set('max_file_mb', Math.max(1, Math.min(1024, Number(e.target.value) || 1)))}
                />
                <span className="text-sm text-secondary">MB</span>
              </span>
            </SettingRow>
            <div className="pt-3">
              <div className="text-sm font-medium text-primary">Allowed file types</div>
              <div className="text-sm text-secondary mb-2">MIME types such as image/png, or image/* for every image. Empty allows any type.</div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {draft.allowed_types.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full bg-gray-100 pl-2.5 pr-1 py-0.5 text-xs font-mono text-gray-800">
                    {t}
                    <button type="button" aria-label={`Remove ${t}`} className="p-0.5 rounded-full hover:bg-gray-200" onClick={() => set('allowed_types', draft.allowed_types.filter((x) => x !== t))}>
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 max-w-sm">
                <input
                  aria-label="Add a file type"
                  className={inputClass}
                  placeholder="e.g. application/pdf"
                  value={newType}
                  disabled={!draft.enabled}
                  onChange={(e) => setNewType(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addType();
                    }
                  }}
                />
                <Button disabled={!/^[a-z]+\/[a-z0-9.+*-]+$/i.test(newType.trim())} onClick={addType}>
                  Add
                </Button>
              </div>
            </div>
          </Card>

          <Card
            title="Folders"
            intro="Each folder has its own rules: who may download and who may upload. Files outside a folder can’t be reached by apps."
            actions={
              <Button
                variant="ghost"
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/rules?tab=folder`)}
              >
                Folder rules
              </Button>
            }
          >
            {draft.folders.length === 0 ? (
              <p className="text-sm text-secondary mb-3">No folders yet.</p>
            ) : (
              <ul className="divide-y mb-3">
                {draft.folders.map((f) => (
                  <li key={f.name} className="flex items-center gap-3 py-2.5">
                    <FolderOpen className="w-4 h-4 text-gray-400" />
                    <span className="flex-1 font-mono text-sm text-primary">{f.name}/</span>
                    {f.pending && <Badge tone="amber">Rules pending</Badge>}
                    <span className="text-xs text-secondary">Added {formatDate(f.created_at)}</span>
                    <button type="button" aria-label={`Delete ${f.name}`} className="p-1.5 rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(f.name)}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addFolder} className="flex items-start gap-2 max-w-md">
              <div className="flex-1">
                <Field label="New folder" error={folderError}>
                  <input className={inputClass} placeholder="e.g. avatars" value={newFolder} maxLength={40} onChange={(e) => setNewFolder(e.target.value.trim())} />
                </Field>
              </div>
              <Button type="submit" className="mt-6" icon={<Plus className="w-4 h-4" />} busy={m.addFolder.isPending} disabled={!newFolder || !!folderError}>
                Add folder
              </Button>
            </form>
          </Card>

          <Card title="Endpoints" intro="Send the public key and, for a signed-in user, their access token.">
            <ul className="flex flex-col gap-2 text-sm">
              {[
                ['GET', '/storage/{folder}', 'List files'],
                ['GET', '/storage/{folder}/{path}', 'Download a file'],
                ['PUT', '/storage/{folder}/{path}', 'Upload or replace a file'],
                ['DELETE', '/storage/{folder}/{path}', 'Delete a file'],
              ].map(([method, path, what]) => (
                <li key={`${method}${path}`} className="flex items-center gap-3">
                  <code className="w-16 text-xs font-semibold text-gray-700">{method}</code>
                  <code className="flex-1 text-xs text-gray-800 break-all">
                    {basePath}
                    {path}
                  </code>
                  <span className="text-xs text-secondary w-40">{what}</span>
                  <CopyButton text={`${basePath}${path}`} label="Copy URL" />
                </li>
              ))}
            </ul>
          </Card>

          {patch && (
            <div className="sticky bottom-4 flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-lg">
              <span className="flex-1 text-sm text-primary">Unsaved storage settings</span>
              <Button onClick={() => data && setDraft(structuredClone(data))}>Discard</Button>
              <Button
                variant="primary"
                busy={m.update.isPending}
                onClick={() =>
                  m.update.mutate(patch, {
                    onSuccess: (saved) => {
                      setDraft(structuredClone(saved));
                      toast.success('Storage settings saved');
                    },
                    onError: (e) => toast.error((e as Error).message),
                  })
                }
              >
                Save changes
              </Button>
            </div>
          )}
        </>
      )}

      <DeleteConfirmModal
        isOpen={!!deleting}
        title={`Delete folder ${deleting ?? ''}/?`}
        message="Apps can no longer reach its files, and its rules are deleted. Files already stored are not deleted."
        confirmLabel="Delete folder"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          const name = deleting;
          setDeleting(null);
          if (name)
            m.removeFolder.mutate(name, {
              onSuccess: () => toast.success(`Folder ${name}/ deleted`),
              onError: (e) => toast.error((e as Error).message),
            });
        }}
      />
    </Screen>
  );
};

export default StorageScreen;
